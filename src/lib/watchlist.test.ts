import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "@/test/renderHook";
import { stubDevice, type MemoryStorage } from "@/test/accounts";
import { isDefaultWatchlist } from "./preferences";
import { readStars, setWatched, useWatchlist } from "./watchlist";

const remote = { name: "Watchlist", position: 0, id: "default", modelSlugs: ["a"] };
let user: string | null;
let watchlists: (typeof remote)[];
let storage: MemoryStorage;

vi.mock("@/lib/useAuth", () => ({ useAuth: () => ({ session: user ? { user: { id: user } } : null }) }));
vi.mock("@/lib/preferences", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/preferences")>()),
  useWatchlists: () => ({ watchlists }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

beforeEach(() => {
  ({ storage } = stubDevice());
  user = null;
  watchlists = [];
});
afterEach(() => vi.unstubAllGlobals());

const watch = (id: string, watched: boolean) => act(() => setWatched(user, id, watched));

it("requires both the reserved name and position for the default list", () => {
  expect(isDefaultWatchlist(remote)).toBe(true);
  expect(isDefaultWatchlist({ ...remote, name: "Other" })).toBe(false);
  expect(isDefaultWatchlist({ ...remote, position: 1 })).toBe(false);
});

it("shows the same stars to every subscriber even when storage throws", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new Error("Storage blocked"); }, removeItem: () => {} });
  const first = renderHook(useWatchlist);
  const second = renderHook(useWatchlist);
  const initial = first.result.current;
  expect(initial).toEqual([]);
  await watch("a", true);
  const added = first.result.current;
  expect(added).toEqual(["a"]);
  expect(second.result.current).toEqual(["a"]);
  expect(readStars(null)).toEqual({ a: true });
  expect(initial).toEqual([]);
  expect(logged).toHaveBeenCalled();
  await watch("a", false);
  expect(first.result.current).toEqual([]);
  expect(second.result.current).toEqual([]);
  expect(added).toEqual(["a"]);
  first.unmount();
  second.unmount();
  logged.mockRestore();
});

it.each([null, "owner"])("records who a star belongs to: %s", async (owner) => {
  user = owner;
  const view = renderHook(useWatchlist);
  await watch("local", true);
  expect(view.result.current).toEqual(["local"]);
  expect(storage.saved("stars", owner)).toEqual({ local: true });
  expect(storage).toHaveLength(1);
  view.unmount();
});

it("lays waiting stars over the account's list without changing it", async () => {
  user = "owner";
  watchlists = [remote];
  const view = renderHook(useWatchlist);
  await watch("b", true);
  await watch("a", false);
  expect(view.result.current).toEqual(["b"]);
  expect(remote.modelSlugs).toEqual(["a"]);
  view.unmount();
  user = null;
  watchlists = [];
  const signedOut = renderHook(useWatchlist);
  expect(signedOut.result.current).toEqual([]);
  signedOut.unmount();
});

it("keeps the last of several quick changes to one star", async () => {
  const view = renderHook(useWatchlist);
  await act(() => Promise.all([setWatched(null, "x", true), setWatched(null, "x", false), setWatched(null, "x", true), setWatched(null, "y", true)]));
  expect(view.result.current).toEqual(["x", "y"]);
  expect(storage.saved("stars", null)).toEqual({ x: true, y: true });
  view.unmount();
});
