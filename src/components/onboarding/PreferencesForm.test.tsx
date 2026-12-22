import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { queryKeys } from "@/lib/queryKeys";
import { supabaseFake } from "@/test/supabaseFake";
import { sleep } from "@/lib/timers";
import { waitFor } from "@/test/renderHook";
import PreferencesForm from "./PreferencesForm";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/lib/useAuth", () => ({ useAuth: () => ({ session: { user: { id: "u1" } } }) }));

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;
let failing: boolean;

function render(loadFails: boolean) {
  failing = loadFails;
  supabaseFake.respond((call) => {
    if (call.table !== "user_preferences") return { data: [] };
    return failing ? { error: { code: "500" } } : { data: { user_id: "u1", interests_makes: ["Porsche"], uses: ["buying"] } };
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  root = createRoot(container);
  act(() => root.render(
    <QueryClientProvider client={client}>
      <MemoryRouter><PreferencesForm /></MemoryRouter>
    </QueryClientProvider>,
  ));
}

afterEach(() => {
  act(() => root.unmount());
  supabaseFake.reset();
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
