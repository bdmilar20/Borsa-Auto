import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "@/test/renderHook";
import {
  WATCHLIST_OWNER_KEY,
  commitWatchlist,
  findDefaultWatchlist,
  getWatchlistIds,
  isWatched,
  toggleWatch,
  useWatchlist,
} from "./watchlist";

const save = vi.fn();
const remote = { name: "Watchlist", position: 0, id: "default", modelSlugs: ["a"] };
let user: string | null;
let source: "supabase" | "local";
let ready: boolean;

vi.mock("@/lib/useAuth", () => ({ useAuth: () => ({ session: user ? { user: { id: user } } : null }) }));
vi.mock("@/lib/preferences", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/preferences")>()),
  useWatchlists: () => ({ watchlists: [remote], source, isSuccess: ready }),
  useSaveWatchlist: () => ({ mutate: save }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

beforeEach(() => {
  vi.stubGlobal("localStorage", { getItem: vi.fn(), setItem: vi.fn() });
  save.mockReset();
  user = "owner";
  source = "supabase";
  ready = true;
});

afterEach(() => {
  commitWatchlist([]);
  vi.unstubAllGlobals();
});

it("requires both the reserved name and position for the default list", () => {
  const others = [{ ...remote, name: "Other" }, { ...remote, position: 1 }];
  expect(findDefaultWatchlist(others)).toBeUndefined();
  expect(findDefaultWatchlist([...others, remote])).toBe(remote);
});

it("shares one in-memory snapshot across subscribers even when storage throws", () => {
  user = null;
  vi.stubGlobal("localStorage", { setItem: () => { throw new Error("Storage blocked"); } });
  const first = renderHook(useWatchlist);
  const second = renderHook(useWatchlist);
  try {
    const initial = first.result.current;
    expect(second.result.current).toBe(initial);
    act(() => toggleWatch("a"));
    const added = first.result.current;
    expect(added).not.toBe(initial);
    expect(initial).toEqual([]);
    expect(added).toEqual(["a"]);
    expect(second.result.current).toBe(added);
    expect(getWatchlistIds()).toBe(added);
    expect(isWatched("a")).toBe(true);
    act(() => toggleWatch("a"));
    expect(first.result.current).toEqual([]);
    expect(first.result.current).toBe(second.result.current);
    expect(added).toEqual(["a"]);
    expect(save).not.toHaveBeenCalled();
  } finally {
    first.unmount();
    second.unmount();
  }
});

it.each([
  [null, "supabase", true],
  ["owner", "local", true],
  ["owner", "supabase", false],
] as const)("stores only locally for user %s, source %s, success %s", (id, backend, success) => {
  user = id;
  source = backend;
  ready = success;
  const view = renderHook(useWatchlist);
  try {
    act(() => toggleWatch("local"));
    expect(view.result.current).toEqual(["local"]);
    expect(localStorage.setItem).toHaveBeenCalledWith("borsa.watchlist.v1", '["local"]');
    expect(save).not.toHaveBeenCalled();
  } finally {
    view.unmount();
  }
});

it("discards another account's local list before syncing the signed-in account", () => {
  commitWatchlist(["private"]);
  vi.mocked(localStorage.getItem).mockImplementation(key => key === WATCHLIST_OWNER_KEY ? "other" : null);
  const view = renderHook(useWatchlist);
  try {
    expect(save).not.toHaveBeenCalled();
    expect(view.result.current).toEqual(["a"]);
    expect(localStorage.setItem).toHaveBeenCalledWith(WATCHLIST_OWNER_KEY, "owner");
    act(() => toggleWatch("b"));
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...remote, modelSlugs: ["a", "b"] });
  } finally {
    view.unmount();
  }
});

it("discards another account's local list when the new owner cannot be recorded", () => {
  commitWatchlist(["private"]);
  vi.mocked(localStorage.getItem).mockImplementation(key => key === WATCHLIST_OWNER_KEY ? "other" : null);
  vi.mocked(localStorage.setItem).mockImplementation(() => { throw new Error("Quota exceeded"); });
  const view = renderHook(useWatchlist);
  try {
    expect(view.result.current).toEqual(["a"]);
    expect(save).not.toHaveBeenCalled();
  } finally {
    view.unmount();
  }
});

it("hydrates once per mounted hook and keeps syncing when the newest subscriber unmounts", () => {
  const first = renderHook(useWatchlist);
  const second = renderHook(useWatchlist);
  try {
    expect(first.result.current).toEqual(["a"]);
    act(() => toggleWatch("a"));
    expect(second.result.current).toEqual([]);
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...remote, modelSlugs: [] });
  } finally {
    second.unmount();
  }
  try {
    act(() => toggleWatch("b"));
    expect(first.result.current).toEqual(["b"]);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith({ ...remote, modelSlugs: ["b"] });
  } finally {
    first.unmount();
  }
  const remounted = renderHook(useWatchlist);
  try {
    expect(remounted.result.current).toEqual(["a", "b"]);
    expect(save).toHaveBeenLastCalledWith({ ...remote, modelSlugs: ["a", "b"] });
  } finally {
    remounted.unmount();
  }
});

it("keeps a newer live registration when an older subscriber unmounts", () => {
  const first = renderHook(useWatchlist);
  const second = renderHook(useWatchlist);
  first.unmount();
  try {
    act(() => toggleWatch("b"));
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...remote, modelSlugs: ["a", "b"] });
  } finally {
    second.unmount();
  }
  toggleWatch("b");
  expect(save).toHaveBeenCalledTimes(1);
});

it("stops syncing on sign-out even with subscribers still mounted", () => {
  const first = renderHook(useWatchlist);
  const second = renderHook(useWatchlist);
  try {
    act(() => toggleWatch("b"));
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...remote, modelSlugs: ["a", "b"] });
    user = null;
    act(() => commitWatchlist([]));
    act(() => toggleWatch("local"));
    expect(first.result.current).toEqual(["local"]);
    expect(second.result.current).toEqual(["local"]);
    expect(save).toHaveBeenCalledTimes(1);
  } finally {
    first.unmount();
    second.unmount();
  }
});

it("uses array identity even when a caller commits equal contents", () => {
  user = null;
  const view = renderHook(useWatchlist);
  try {
    const previous = view.result.current;
    const replacement = [...previous];
    act(() => commitWatchlist(replacement));
    expect(view.result.current).toBe(replacement);
    expect(view.result.current).not.toBe(previous);
  } finally {
    view.unmount();
  }
});
