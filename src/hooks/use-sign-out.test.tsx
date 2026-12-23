import { act, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, expect, it, onTestFinished, vi } from "vitest";
import { onlineManager } from "@tanstack/react-query";
import TopNav from "@/components/layout/TopNav";
import Sessions from "@/components/settings/Sessions";
import { useDefaultWatchlistSync } from "@/hooks/use-default-watchlist-sync";
import { usePreferences, useSaveGarageCar, useSaveWatchlist, useUpdatePreferences } from "@/lib/preferences";
import { readDevice } from "@/lib/deviceStore";
import { sleep } from "@/lib/timers";
import { AuthContext } from "@/lib/useAuth";
import { readStars, setWatched } from "@/lib/watchlist";
import { accountServer, isWrite, sessionFor, stubDevice } from "@/test/accounts";
import { defined } from "@/test/defined";
import { renderHook, waitFor } from "@/test/renderHook";
import { supabaseFake, type Reply } from "@/test/supabaseFake";

const { signOut } = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("@/integrations/supabase/client", async () => {
  const { client } = (await import("@/test/supabaseFake")).supabaseFake;
  return { supabase: { ...client, auth: { ...client.auth, signOut } } };
});
vi.mock("@/hooks/use-command-palette", () => ({ useCommandPalette: () => ({}) }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});

const control = (text: string) =>
  defined([...document.querySelectorAll<HTMLElement>('button, [role="menuitem"]')].find((item) => item.textContent === text));
const everywhere = () => control("Sign out of all devices");
const click = (button: HTMLElement) => act(async () => button.click());

async function fromMenu() {
  const trigger = defined(document.querySelector('[aria-label="Account"]'));
  await act(async () => {
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  await click(control("Sign out"));
}

async function open() {
  stubDevice();
  signOut.mockReset().mockResolvedValue({ error: null });
  const server = accountServer({ user_preferences: [{ user_id: "a" }] });
  const writes: ((reply?: Reply) => void)[] = [];
  server.intercept = (call) => {
    if (isWrite(call)) return new Promise<Reply>((resolve) => writes.push((reply) => resolve(reply ?? server.handle(call))));
  };
  supabaseFake.respond(server.respond);
  let switchTo = (_id: string) => {};
  function Account({ children }: { children: ReactNode }) {
    const [id, setId] = useState("a");
    switchTo = setId;
    return (
      <AuthContext.Provider value={{ session: sessionFor(id), loading: false }}>
        <MemoryRouter initialEntries={["/settings"]}>
          {children}
          {createPortal(<><TopNav /><Sessions /></>, document.body)}
        </MemoryRouter>
      </AuthContext.Provider>
    );
  }
  const view = renderHook(
    () => {
      useDefaultWatchlistSync();
      return {
        loaded: usePreferences().isSuccess,
        settings: useUpdatePreferences().mutate,
        garage: useSaveGarageCar().mutate,
        list: useSaveWatchlist().mutate,
        path: useLocation().pathname,
      };
    },
    (children) => <Account>{children}</Account>,
  );
  onTestFinished(view.unmount);
  await waitFor(() => expect(view.result.current.loaded).toBe(true));
  const reply = async (response?: Reply) => {
    await waitFor(() => expect(writes.length).toBeGreaterThan(0));
    await act(async () => defined(writes.shift())(response));
  };
  return { ...view, server, writes, reply, switchTo };
}

it.each(["settings", "garage"])("waits for the last queued %s save and signs out once", async (last) => {
  const { result, server, reply, writes } = await open();
  const car = { modelSlug: "car", year: null, purchasePrice: null, purchaseDate: null, notes: null };
  act(() => {
    result.current.settings({ budget: "first" });
    result.current.settings({ budget: "second" });
    result.current.garage({ ...car, id: "one" });
    result.current.garage({ ...car, id: "two" });
  });
  await waitFor(() => expect(writes).toHaveLength(2));
  await fromMenu();
  await click(everywhere());
  expect(signOut).not.toHaveBeenCalled();
  await reply();
  await reply();
  if (last === "settings") writes.reverse();
  await reply();
  expect(signOut).not.toHaveBeenCalled();
  await reply();
  expect(server.tables.user_preferences[0].budget).toBe("second");
  expect(server.tables.user_garage.map((row) => row.id)).toEqual(["one", "two"]);
  expect(signOut.mock.calls).toEqual([[]]);
  expect(result.current.path).toBe("/login");
});

it("cancels the wait on account change and ignores the old account's pending save", async () => {
  const { result, switchTo, reply } = await open();
  act(() => result.current.settings({ budget: "first" }));
  await click(everywhere());
  await act(async () => switchTo("b"));
  expect(signOut).not.toHaveBeenCalled();
  await click(everywhere());
  expect(signOut).toHaveBeenCalledTimes(1);
  await reply();
  expect(signOut).toHaveBeenCalledTimes(1);
  expect(result.current.path).toBe("/login");
});

it("offers to stay signed in when a save fails", async () => {
  const { result, reply } = await open();
  act(() => result.current.settings({ budget: "lost" }));
  await fromMenu();
  await reply({ error: { code: "500" } });
  expect(signOut).not.toHaveBeenCalled();
  const dialog = document.querySelector('[role="alertdialog"]');
  expect(dialog).toHaveTextContent("Some changes aren't saved");
  expect(dialog).toHaveTextContent("Signing out now will lose them.");
  await click(control("Stay signed in"));
  expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  expect(result.current.path).toBe("/settings");
  expect(signOut).not.toHaveBeenCalled();
});

it("asks after five seconds offline and lets the user sign out everywhere immediately", async () => {
  const { result, queryClient } = await open();
  onlineManager.setOnline(false);
  await act(async () => result.current.settings({ budget: "paused" }));
  expect(queryClient.getMutationCache().getAll()[0].state.isPaused).toBe(true);
  vi.useFakeTimers();
  await click(everywhere());
  expect(everywhere()).toBeDisabled();
  await act(() => vi.advanceTimersByTimeAsync(4999));
  expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(signOut).not.toHaveBeenCalled();
  expect(document.querySelector('[role="alertdialog"]')).toHaveTextContent("Some changes aren't saved");
  await click(control("Sign out anyway"));
  expect(signOut.mock.calls).toEqual([[{ scope: "global" }]]);
  expect(result.current.path).toBe("/login");
});

it("ignores stars alone but waits for a watchlist queued behind them", async () => {
  const { result, server, writes, reply } = await open();
  await act(() => setWatched("a", "car", true));
  await waitFor(() => expect(writes).toHaveLength(1));
  signOut.mockResolvedValueOnce({ error: { message: "Try again" } });
  await click(everywhere());
  expect(signOut).toHaveBeenCalledTimes(1);
  expect(document.body).toHaveTextContent("Try again");
  act(() => result.current.list({ id: "list", name: "Saved", position: 1 }));
  await click(everywhere());
  await reply();
  expect(signOut).toHaveBeenCalledTimes(1);
  await reply();
  expect(server.tables.user_watchlists).toContainEqual(expect.objectContaining({ name: "Saved" }));
  expect(signOut).toHaveBeenCalledTimes(2);
  expect(result.current.path).toBe("/login");
});

it("shows a menu sign-out error and stays on the page", async () => {
  const { result } = await open();
  signOut.mockResolvedValueOnce({ error: { message: "Try again" } });
  await fromMenu();
  expect(result.current.path).toBe("/settings");
  expect(document.body).toHaveTextContent("Try again");
});

it.each([true, false])("drops paused changes only after successful sign-out (%s)", async (success) => {
  const { result, queryClient, writes, switchTo, reply } = await open();
  onlineManager.setOnline(false);
  await act(async () => {
    result.current.settings({ budget: "paused" });
    result.current.settings({ density: "compact" });
  });
  if (!success) signOut.mockResolvedValueOnce({ error: { message: "Try again" } });
  vi.useFakeTimers();
  await click(everywhere());
  await act(() => vi.advanceTimersByTimeAsync(5000));
  await click(control("Sign out anyway"));
  vi.useRealTimers();
  if (success) {
    await act(async () => switchTo("b"));
    await act(async () => switchTo("a"));
  } else {
    expect(document.body).toHaveTextContent("Try again");
    expect(result.current.path).toBe("/settings");
  }
  await act(async () => onlineManager.setOnline(true));
  if (!success) {
    await reply();
    await reply();
  }
  expect(writes).toHaveLength(0);
  expect(queryClient.isMutating()).toBe(0);
  act(() => result.current.settings({ budget: "new" }));
  await reply();
});

it("does not send a queued save after signing out during the first write", async () => {
  const { result, writes, reply } = await open();
  act(() => {
    result.current.settings({ budget: "sending" });
    result.current.settings({ density: "compact" });
  });
  await waitFor(() => expect(writes).toHaveLength(1));
  vi.useFakeTimers();
  await click(everywhere());
  await act(() => vi.advanceTimersByTimeAsync(5000));
  await click(control("Sign out anyway"));
  vi.useRealTimers();
  await reply();
  expect(writes).toHaveLength(0);
});

it("discards a list waiting for its read and preserves device stars", async () => {
  const { result, server, writes } = await open();
  await act(() => setWatched("a", "waiting", true));
  await waitFor(() => expect(writes).toHaveLength(1));
  await act(async () => defined(writes.shift())({ error: { code: "500" } }));
  expect(readStars("a")).toEqual({ waiting: true });
  let release = () => {};
  let reading = false;
  const held = new Promise<void>((resolve) => { release = resolve; });
  const intercept = server.intercept;
  server.intercept = (call) => {
    if (isWrite(call)) return intercept(call);
    if (call.table === "user_watchlists") {
      reading = true;
      return held.then(() => server.handle(call));
    }
  };
  act(() => result.current.list({ id: "abandoned", name: "Abandoned", position: 1 }));
  await waitFor(() => expect(reading).toBe(true));
  vi.useFakeTimers();
  await click(everywhere());
  await act(() => vi.advanceTimersByTimeAsync(5000));
  await click(control("Sign out anyway"));
  vi.useRealTimers();
  await act(async () => release());
  expect(result.current.path).toBe("/login");
  expect(writes).toHaveLength(0);
  expect(readStars("a")).toEqual({ waiting: true });
});

it.each([true, false])("holds paused saves while signing out, then drops or sends them (%s)", async (success) => {
  const { result, server, writes, reply } = await open();
  onlineManager.setOnline(false);
  await act(async () => result.current.settings({ budget: "abandoned" }));
  let answer = (_reply: { error: unknown }) => {};
  signOut.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
  vi.useFakeTimers();
  await click(everywhere());
  await act(() => vi.advanceTimersByTimeAsync(5000));
  vi.useRealTimers();
  await click(control("Sign out anyway"));
  await act(async () => onlineManager.setOnline(true));
  await act(() => sleep(20));
  expect(writes).toHaveLength(0);
  await act(async () => answer({ error: success ? null : { message: "Try again" } }));
  if (!success) await reply();
  await act(() => sleep(20));
  expect(writes).toHaveLength(0);
  expect(server.tables.user_preferences[0].budget).toBe(success ? undefined : "abandoned");
});

it("does not keep an abandoned list on the device when its reply says the table is missing", async () => {
  const { result, server } = await open();
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  server.intercept = (call) => (call.table === "user_watchlists" ? held.then(() => ({ error: { code: "PGRST205" } })) : undefined);
  act(() => result.current.list({ id: "abandoned", name: "Abandoned", position: 1 }));
  vi.useFakeTimers();
  await click(everywhere());
  await act(() => vi.advanceTimersByTimeAsync(5000));
  vi.useRealTimers();
  await click(control("Sign out anyway"));
  expect(result.current.path).toBe("/login");
  release();
  await act(() => sleep(20));
  expect(readDevice("watchlists", "a")).toBeNull();
});
