import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { queryKeys } from "@/lib/queryKeys";
import { accountServer, isWrite, stubDevice, type MemoryStorage } from "@/test/accounts";
import { supabaseFake } from "@/test/supabaseFake";
import { sleep } from "@/lib/timers";
import { waitFor } from "@/test/renderHook";
import PreferencesForm from "./PreferencesForm";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/lib/useAuth", () => ({ useAuth: () => ({ session: account ? { user: { id: account } } : null }) }));

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;
let failing: boolean;
let account: string | null = "u1";
let storage: MemoryStorage;

function render(loadFails: boolean) {
  ({ storage } = stubDevice());
  failing = loadFails;
  supabaseFake.respond((call) => {
    if (call.table !== "user_preferences") return { data: [] };
    return failing ? { error: { code: "500" } } : { data: { user_id: "u1", interests_makes: ["Porsche"], uses: ["buying"] } };
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  root = createRoot(container);
  mount();
}

function mount() {
  act(() => root.render(
    <QueryClientProvider client={client}>
      <MemoryRouter><PreferencesForm /></MemoryRouter>
    </QueryClientProvider>,
  ));
}

afterEach(() => {
  act(() => root.unmount());
  supabaseFake.reset();
  account = "u1";
  vi.unstubAllGlobals();
});

it("offers no answers to change when the saved ones failed to load, and shows them once they do", async () => {
  render(true);
  await waitFor(() => expect(container.querySelector('[role="status"]')).toHaveTextContent("Your settings are unavailable right now."));
  expect(container.querySelectorAll("button")).toHaveLength(0);

  failing = false;
  await act(() => client.invalidateQueries({ queryKey: queryKeys.preferences("u1") }));
  await waitFor(() => expect(container).toHaveTextContent("Saved to your account"));
  expect(container.querySelector('[role="status"]')).toBeNull();
});

it("keeps the loaded answers when a background refresh fails", async () => {
  render(false);
  await waitFor(() => expect(container).toHaveTextContent("Saved to your account"));
  failing = true;
  await act(() => client.invalidateQueries({ queryKey: queryKeys.preferences("u1") }));
  await act(() => sleep(20));
  expect(client.getQueryState(queryKeys.preferences("u1"))?.status).toBe("error");
  expect(container.querySelector('[role="status"]')).toBeNull();
  expect(container).toHaveTextContent("Saved to your account");
  expect(container.querySelectorAll("button").length).toBeGreaterThan(0);
});

const choose = (label: string) =>
  act(() => Array.from(container.querySelectorAll("button")).find((button) => button.textContent === label)?.click());

it("does not claim a change is saved when the save and its refresh both fail", async () => {
  render(false);
  await waitFor(() => expect(container).toHaveTextContent("Saved to your account"));
  let refuse = () => {};
  const refused = new Promise<void>((resolve) => { refuse = resolve; });
  supabaseFake.respond((call) => {
    if (call.table !== "user_preferences") return { data: [] };
    return isWrite(call) ? refused.then(() => ({ error: { code: "500" } })) : { error: { code: "500" } };
  });
  choose("Compact");
  await waitFor(() => expect(container).toHaveTextContent("Saving…"));
  expect(container).not.toHaveTextContent("Saved to your account");
  await act(async () => refuse());
  await waitFor(() => expect(container).toHaveTextContent("Your last change was not saved."));
  await waitFor(() => expect(client.getQueryState(queryKeys.preferences("u1"))?.status).toBe("error"));
  expect(container).not.toHaveTextContent("Saved to your account");

  supabaseFake.respond((call) =>
    call.table === "user_preferences" ? { data: isWrite(call) ? [{ user_id: "u1", density: "compact" }] : { user_id: "u1", density: "compact" } } : { data: [] });
  choose("Compact");
  await waitFor(() => expect(container).toHaveTextContent("Saved to your account"));
});

it("does not claim a change is saved when the device is full", async () => {
  account = null;
  render(false);
  await waitFor(() => expect(container).toHaveTextContent("Saved on this device"));
  storage.fill();
  choose("Compact");
  await waitFor(() => expect(container).toHaveTextContent("Your last change was not saved."));
  expect(container).not.toHaveTextContent("Saved on this device");
});

it("sends just the changed answer even after a queued failure", async () => {
  render(false);
  await waitFor(() => expect(container).toHaveTextContent("Saved to your account"));
  const server = accountServer({ user_preferences: [{ user_id: "u1", budget: "phone", uses: ["buying"] }] });
  let refuse = () => {};
  const held = new Promise<void>((resolve) => { refuse = resolve; });
  let first = true;
  supabaseFake.respond((call) => {
    if (first && isWrite(call)) {
      first = false;
      return held.then(() => ({ error: { code: "500" } }));
    }
    return server.handle(call);
  });
  choose("Selling");
  await waitFor(() => expect(container).toHaveTextContent("Saving…"));
  choose("Under $25k");
  await act(async () => refuse());
  await waitFor(() => expect(client.isMutating()).toBe(0));
  expect(server.tables.user_preferences[0]).toMatchObject({ budget: "under-25k", uses: ["buying"] });
  server.edit("user_preferences", "u1", { budget: "phone" });
  choose("Following the market");
  await waitFor(() => expect(server.tables.user_preferences[0].uses).toContain("following-market"));
  expect(server.tables.user_preferences[0].budget).toBe("phone");
});

it("keeps pending and failed status across Settings remounts for this account", async () => {
  render(false);
  await waitFor(() => expect(container).toHaveTextContent("Saved to your account"));
  let refuse = () => {};
  const held = new Promise<void>((resolve) => { refuse = resolve; });
  supabaseFake.respond((call) => isWrite(call) ? held.then(() => ({ error: { code: "500" } })) : { data: null });
  choose("Compact");
  await waitFor(() => expect(container).toHaveTextContent("Saving…"));
  act(() => root.render(null));
  mount();
  expect(container).toHaveTextContent("Saving…");
  await act(async () => refuse());
  await waitFor(() => expect(container).toHaveTextContent("Your last change was not saved."));
  act(() => root.render(null));
  mount();
  expect(container).toHaveTextContent("Your last change was not saved.");
  account = "u2";
  mount();
  await waitFor(() => expect(container).toHaveTextContent("Saved to your account"));
});

it("does not send a refused choice again with the next choice in the same question", async () => {
  render(false);
  await waitFor(() => expect(container).toHaveTextContent("Saved to your account"));
  const server = accountServer({ user_preferences: [{ user_id: "u1", uses: ["buying"] }] });
  let refuse = () => {};
  const held = new Promise<void>((resolve) => { refuse = resolve; });
  let first = true;
  supabaseFake.respond((call) => {
    if (!first || !isWrite(call)) return server.handle(call);
    first = false;
    return held.then(() => ({ error: { code: "500" } }));
  });
  choose("Selling");
  await waitFor(() => expect(container).toHaveTextContent("Saving…"));
  choose("Following the market");
  await act(async () => refuse());
  await waitFor(() => expect(client.isMutating()).toBe(0));
  expect(server.tables.user_preferences[0].uses).toEqual(["buying", "following-market"]);
});
