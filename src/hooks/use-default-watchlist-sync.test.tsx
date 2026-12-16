import { act, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { argsOf, type Call } from "@/test/supabaseFake";
import { renderHook, waitFor } from "@/test/renderHook";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));

class MemoryStorage implements Storage {
  private items = new Map<string, string>();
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
