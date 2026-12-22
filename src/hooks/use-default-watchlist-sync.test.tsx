import { act, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sleep } from "@/lib/timers";
import { argsOf, type Call } from "@/test/supabaseFake";
import { renderHook, waitFor } from "@/test/renderHook";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));

class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  private capacity = Infinity;
  private get used() {
    return [...this.items].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  }
  fill() {
    this.capacity = this.used;
  }
  free() {
    this.capacity = Infinity;
  }
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    const old = this.items.get(key);
    const freed = old === undefined ? 0 : key.length + old.length;
    if (this.used - freed + key.length + value.length > this.capacity) throw new Error("Quota exceeded");
    this.items.set(key, String(value));
  }
}

const sessionFor = (id: string): Session => ({
  access_token: "test",
  refresh_token: "test",
  expires_in: 3600,
  expires_at: 4102444800,
  token_type: "bearer",
  user: {
    id,
    aud: "authenticated",
    role: "authenticated",
    email: `${id}@example.com`,
    app_metadata: {},
    user_metadata: {},
    identities: [],
    created_at: "2026-01-01T00:00:00Z",
  } satisfies User,
});

describe("useDefaultWatchlistSync", () => {
  it("merges local watchlist into remote default watchlist and pushes changes", async () => {
    vi.resetModules();
    vi.stubGlobal("localStorage", new MemoryStorage());
    window.localStorage.setItem("borsa.watchlist.v1", JSON.stringify(["bmw/e30-m3"]));

    const { supabaseFake } = await import("@/test/supabaseFake");
    supabaseFake.reset();
    supabaseFake.respond((call) => {
      if (call.table === "user_watchlists" && call.ops.some(([op]) => op === "upsert")) {
        return { data: [{ id: "wl-1", name: "Watchlist", model_slugs: ["porsche/911", "bmw/e30-m3"], position: 0 }] };
      }
      if (call.table === "user_watchlists") {
        return { data: [{ id: "wl-1", name: "Watchlist", model_slugs: ["porsche/911"], position: 0 }] };
      }
      return { data: [] };
    });

    const { AuthContext } = await import("@/lib/useAuth");
    const { toggleWatch, useWatchlist } = await import("@/lib/watchlist");

    const wrap = (children: ReactNode) => (
      <AuthContext.Provider value={{ session: sessionFor("u1"), loading: false }}>
        {children}
      </AuthContext.Provider>
    );

    const { result, unmount } = renderHook(() => useWatchlist(), wrap);

    await waitFor(() => {
      expect(result.current).toEqual(["porsche/911", "bmw/e30-m3"]);
    });

    await waitFor(() => {
      const upserts = supabaseFake.calls.filter((c) => c.ops.some(([op]) => op === "upsert"));
      expect(upserts.length).toBeGreaterThanOrEqual(1);
    });

    act(() => {
      toggleWatch("ferrari/355");
    });

    await waitFor(() => {
      const upserts = supabaseFake.calls.filter((c) => c.ops.some(([op]) => op === "upsert"));
      const last = upserts[upserts.length - 1] as Call;
      expect(argsOf(last, "upsert")?.[0]).toEqual(
        expect.objectContaining({
          id: "wl-1",
          name: "Watchlist",
          model_slugs: ["porsche/911", "bmw/e30-m3", "ferrari/355"],
        }),
      );
    });

    unmount();
    vi.unstubAllGlobals();
  });
});

describe("watchlist ownership", () => {
  let storage: MemoryStorage;
  let lists: Record<string, string[] | "fails">;

  beforeEach(() => {
    storage = new MemoryStorage();
    lists = { a: ["remote/a"], b: ["remote/b"] };
    vi.stubGlobal("localStorage", storage);
  });
  afterEach(() => vi.unstubAllGlobals());

  async function open(userId: string | null, { noRow = false } = {}) {
    vi.resetModules();
    const { supabaseFake: fake } = await import("@/test/supabaseFake");
    fake.reset();
    fake.respond((call) => {
      if (call.ops.some(([op]) => op === "upsert")) return { data: null };
      const list = lists[String(argsOf(call, "eq")?.[1])];
      if (list === "fails") return { error: { code: "500" } };
      return { data: noRow ? [] : [{ id: "wl", name: "Watchlist", model_slugs: list, position: 0 }] };
    });
    const { AuthContext } = await import("@/lib/useAuth");
    const { useWatchlists } = await import("@/lib/preferences");
    const { toggleWatch, useWatchlist } = await import("@/lib/watchlist");
    let signIn: (id: string | null) => void = () => {};
    function Account({ children }: { children: ReactNode }) {
      const [id, setId] = useState(userId);
      signIn = setId;
      return (
        <AuthContext.Provider value={{ session: id ? sessionFor(id) : null, loading: false }}>{children}</AuthContext.Provider>
      );
    }
    const seen: string[][] = [];
    const view = renderHook(
      () => {
        const ids = useWatchlist();
        seen.push(ids);
        return { ids, lists: useWatchlists() };
      },
      (children) => <Account>{children}</Account>,
    );
    const settled = () => waitFor(() => {
      expect(view.queryClient.isFetching()).toBe(0);
      expect(view.queryClient.isMutating()).toBe(0);
    });
    await settled();
    await act(() => sleep(10));
    return {
      ids: () => view.result.current.ids,
      seen: () => seen.flat(),
      uploads: () =>
        fake.calls.flatMap((call) => {
          const row = argsOf(call, "upsert")?.[0];
          return row ? [row] : [];
        }),
      switchTo: async (id: string | null) => {
        act(() => signIn(id));
        await settled();
        await act(() => sleep(10));
      },
      star: async (...ids: string[]) => {
        act(() => ids.forEach((id) => toggleWatch(id)));
        await settled();
      },
      refresh: async () => {
        await act(() => view.queryClient.invalidateQueries());
        await act(() => sleep(10));
      },
      close: view.unmount,
    };
  }

  const legacy = (ids: string[], owner?: string) => {
    storage.setItem("borsa.watchlist.v1", JSON.stringify(ids));
    if (owner) storage.setItem("borsa.watchlist.owner.v1", owner);
  };

  it("never gives account B the stars of account A after B's save hits a full storage", async () => {
    lists.a = [];
    lists.b = Array.from({ length: 20 }, (_, i) => `remote/b${i}`);
    legacy(["private/a"], "a");
    const setItem = storage.setItem.bind(storage);
    storage.setItem = (key, value) => {
      if (value.length > 60) throw new Error("Quota exceeded");
      setItem(key, value);
    };
    const first = await open("b");
    expect(first.ids()).toEqual(lists.b);
    first.close();

    const second = await open("b");
    expect(second.seen()).not.toContain("private/a");
    expect(second.uploads()).toEqual([]);
    second.close();

    expect(storage.getItem("borsa.watchlist.v1")).toBe('["private/a"]');
  });

  it("hides account A's stars from account B when B's list fails to load", async () => {
    legacy(["private/a"], "a");
    lists.b = "fails";
    const view = await open("b");
    expect(view.seen()).toEqual([]);
    await view.star("mine/b");
    expect(view.ids()).toEqual(["mine/b"]);
    view.close();

    lists.b = ["remote/b"];
    const again = await open("b");
    expect(again.ids()).toEqual(["remote/b", "mine/b"]);
    expect(again.uploads()).toEqual([expect.objectContaining({ user_id: "b", model_slugs: ["remote/b", "mine/b"] })]);
    again.close();
  });

  it("keeps each account's own stars through sign-out and switching", async () => {
    lists.a = "fails";
    lists.b = "fails";
    const view = await open("a");
    await view.star("mine/a");
    await view.switchTo(null);
    expect(view.ids()).toEqual([]);
    await view.switchTo("b");
    expect(view.ids()).toEqual([]);
    await view.star("mine/b");
    await view.switchTo("a");
    expect(view.ids()).toEqual(["mine/a"]);
    view.close();

    const reloaded = await open("b");
    expect(reloaded.ids()).toEqual(["mine/b"]);
    reloaded.close();
  });

  it.each(["a", "b"])("sets marked stars from the old format aside instead of trusting the marker (%s signs in)", async (id) => {
    legacy(["private/a"], "b");
    for (const read of ["fails", [`remote/${id}`]] as const) {
      lists[id] = read === "fails" ? read : [...read];
      const view = await open(id);
      expect(view.ids()).toEqual(read === "fails" ? [] : read);
      await view.switchTo(null);
      expect(view.seen()).not.toContain("private/a");
      expect(view.uploads()).toEqual([]);
      view.close();
    }
    expect(storage.getItem("borsa.watchlist.v1")).toBe('["private/a"]');
    expect(storage.getItem("borsa.watchlist.owner.v1")).toBe("b");
  });

  it.each(["signs in as b", "stars another car first"])("does not reuse device stars another tab claimed for A when it %s", async (step) => {
    lists.a = [];
    legacy(["private/a"]);
    const stale = await open(null);
    expect(stale.ids()).toEqual(["private/a"]);
    const other = await open("a");
    expect(other.ids()).toEqual(["private/a"]);
    other.close();

    const added = step === "signs in as b" ? [] : ["mine/b"];
    for (const id of added) await stale.star(id);
    const before = stale.uploads().length;
    await stale.switchTo("b");
    expect(stale.ids()).toEqual(["remote/b", ...added]);
    expect(JSON.stringify(stale.uploads().slice(before))).not.toContain("private/a");
    stale.close();
  });

  it("does not give B device stars it failed to claim for A once another tab has", async () => {
    lists.a = [];
    legacy(["private/a"]);
    storage.fill();
    const stale = await open("a");
    expect(stale.ids()).toEqual([]);
    await stale.switchTo(null);
    storage.free();
    const other = await open("a");
    expect(other.ids()).toEqual(["private/a"]);
    other.close();
    await stale.switchTo("b");
    expect(stale.ids()).toEqual(["remote/b"]);
    expect(JSON.stringify(stale.uploads())).not.toMatch(/"user_id":"b"[^}]*private/);
    stale.close();
  });

  it("keeps stars made without an account, and hands them to the first account only", async () => {
    legacy(["old/device"]);
    const device = await open(null);
    expect(device.ids()).toEqual(["old/device"]);
    await device.star("new/device");
    expect(device.uploads()).toEqual([]);
    device.close();

    const view = await open("a");
    expect(view.ids()).toEqual(["remote/a", "old/device", "new/device"]);
    await view.switchTo("b");
    expect(view.ids()).toEqual(["remote/b"]);
    expect(view.uploads()).toHaveLength(1);
    view.close();
  });

  it("does not hand out accountless stars it cannot record an owner for", async () => {
    legacy(["old/device"]);
    storage.fill();
    const view = await open("a");
    expect(view.uploads()).toEqual([]);
    view.close();
    const device = await open(null);
    expect(device.ids()).toEqual(["old/device"]);
    device.close();
  });

  it("keeps a star another tab of the same account added, on screen and in the upload", async () => {
    const first = await open("a");
    const second = await open("a");
    await second.star("tab/two");
    second.close();
    await first.star("tab/one");
    expect(first.ids()).toEqual(["remote/a", "tab/two", "tab/one"]);
    expect(first.uploads().slice(-1)).toEqual([
      expect.objectContaining({ model_slugs: ["remote/a", "tab/two", "tab/one"] }),
    ]);
    await first.star("tab/two");
    expect(first.ids()).toEqual(["remote/a", "tab/one"]);
    first.close();
  });

  it("uploads one default list when two cars are starred before the first save lands", async () => {
    lists.a = [];
    const view = await open("a", { noRow: true });
    await view.star("one", "two");
    expect(view.uploads().slice(-1)).toEqual([expect.objectContaining({ model_slugs: ["one", "two"] })]);
    expect(new Set(view.uploads().map((row) => JSON.stringify(Object.entries(row).find(([k]) => k === "id")))).size).toBe(1);
    view.close();
  });

  it("keeps uploading stars after a background refresh fails", async () => {
    const view = await open("a");
    lists.a = "fails";
    await view.refresh();
    await view.star("mine/a");
    expect(view.uploads()).toEqual([expect.objectContaining({ model_slugs: ["remote/a", "mine/a"] })]);
    view.close();
  });
});
