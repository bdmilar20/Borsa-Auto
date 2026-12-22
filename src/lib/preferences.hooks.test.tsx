import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { argsOf, type Call, type Reply } from "@/test/supabaseFake";
import { renderHook, waitFor } from "@/test/renderHook";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));

async function load() {
  vi.resetModules();
  const { supabaseFake } = await import("@/test/supabaseFake");
  supabaseFake.reset();
  const prefs = await import("@/lib/preferences");
  const { AuthContext } = await import("@/lib/useAuth");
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
  const as = (userId: string | null) => (children: ReactNode) => (
    <AuthContext.Provider
      value={{ session: userId ? sessionFor(userId) : null, loading: false }}
    >
      {children}
    </AuthContext.Provider>
  );
  return { fake: supabaseFake, prefs, as };
}

const MISSING = { code: "PGRST205", message: "Could not find the table" };
const byTable =
  (replies: Record<string, Reply | ((call: Call) => Reply)>) =>
  (call: Call): Reply => {
    const r = replies[call.table];
    return typeof r === "function" ? r(call) : (r ?? { data: [] });
  };
const isWrite = (call: Call) => call.ops.some(([op]) => op === "upsert" || op === "insert" || op === "delete");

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
Object.defineProperty(window, "localStorage", { value: new MemoryStorage(), configurable: true });

beforeEach(() => window.localStorage.clear());

describe("usePreferences", () => {
  it("signed out, reads what was saved locally and never calls the database", async () => {
    const { fake, prefs, as } = await load();
    window.localStorage.setItem(prefs.LOCAL_KEYS.preferences, JSON.stringify({ density: "compact" }));
    const { result } = renderHook(() => prefs.usePreferences(), as(null));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.preferences.density).toBe("compact");
    expect(result.current.preferences.defaultRange).toBe("1Y");
    expect(result.current.source).toBe("local");
    expect(fake.calls).toHaveLength(0);
  });

  it("signed out, falls back to the defaults when the saved value is not JSON", async () => {
    const { prefs, as } = await load();
    window.localStorage.setItem(prefs.LOCAL_KEYS.preferences, "{not json");
    const { result } = renderHook(() => prefs.usePreferences(), as(null));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.preferences).toEqual(prefs.DEFAULT_PREFERENCES);
  });

  it("signed in, reads the user's row, and fills missing or malformed columns with defaults", async () => {
    const { fake, prefs, as } = await load();
    fake.respond(
      byTable({
        user_preferences: {
          data: { user_id: "u1", density: "compact", default_range: null, interests_makes: "Porsche", onboarded_at: "2026-01-02T00:00:00Z" },
        },
      }),
    );
    const { result } = renderHook(() => prefs.usePreferences(), as("u1"));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.source).toBe("supabase");
    expect(result.current.preferences).toMatchObject({
      density: "compact",
      defaultRange: "1Y",
      interestsMakes: [],
      onboardedAt: "2026-01-02T00:00:00Z",
    });
    expect(argsOf(fake.calls[0], "eq")).toEqual(["user_id", "u1"]);
  });

  it("copies local preferences into a first row, then clears the local copy", async () => {
    const { fake, prefs, as } = await load();
    window.localStorage.setItem(prefs.LOCAL_KEYS.preferences, JSON.stringify({ onboardedAt: "2026-03-01T00:00:00Z" }));
    fake.respond(byTable({ user_preferences: { data: null } }));
    const { result } = renderHook(() => prefs.usePreferences(), as("u1"));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const upsert = fake.calls.find(isWrite);
    expect(argsOf(upsert as Call, "upsert")?.[0]).toMatchObject({ user_id: "u1", onboarded_at: "2026-03-01T00:00:00Z" });
    expect(result.current.preferences.onboardedAt).toBe("2026-03-01T00:00:00Z");
    expect(window.localStorage.getItem(prefs.LOCAL_KEYS.preferences)).toBeNull();
  });

  it("does not overwrite an existing row with local preferences", async () => {
    const { fake, prefs, as } = await load();
    window.localStorage.setItem(prefs.LOCAL_KEYS.preferences, JSON.stringify({ density: "compact" }));
    fake.respond(byTable({ user_preferences: { data: { user_id: "u1", density: "comfortable" } } }));
    const { result } = renderHook(() => prefs.usePreferences(), as("u1"));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.preferences.density).toBe("comfortable");
    expect(fake.calls.some(isWrite)).toBe(false);
  });

  it("uses local storage when the table is missing, and stops asking for it", async () => {
    const { fake, prefs, as } = await load();
    window.localStorage.setItem(prefs.LOCAL_KEYS.preferences, JSON.stringify({ density: "compact" }));
    fake.respond(() => ({ error: MISSING }));
    const first = renderHook(() => prefs.usePreferences(), as("u1"));
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    expect(first.result.current.source).toBe("local");
    expect(first.result.current.preferences.density).toBe("compact");

    const asked = fake.calls.length;
    const second = renderHook(() => prefs.useGarage(), as("u1"));
    await waitFor(() => expect(second.result.current.isSuccess).toBe(true));
    expect(second.result.current.source).toBe("local");
    expect(fake.calls).toHaveLength(asked);
  });

  it("reports any other database error instead of hiding it behind local data", async () => {
    const { fake, prefs, as } = await load();
    const error = { code: "42501", message: "permission denied" };
    fake.respond(() => ({ error }));
    const { result } = renderHook(() => prefs.usePreferences(), as("u1"));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBe(error);
    expect(result.current.preferences).toEqual(prefs.DEFAULT_PREFERENCES);
  });
});

describe("useUpdatePreferences", () => {
  it("signed out, keeps working when browser storage throws", async () => {
    const { prefs, as } = await load();
    const blocked = () => {
      throw new Error("storage blocked");
    };
    const spies = [
      vi.spyOn(window.localStorage, "getItem").mockImplementation(blocked),
      vi.spyOn(window.localStorage, "setItem").mockImplementation(blocked),
      vi.spyOn(window.localStorage, "removeItem").mockImplementation(blocked),
    ];
    const { result } = renderHook(() => ({ read: prefs.usePreferences(), write: prefs.useUpdatePreferences() }), as(null));
    await waitFor(() => expect(result.current.read.isSuccess).toBe(true));
    expect(result.current.read.preferences).toEqual(prefs.DEFAULT_PREFERENCES);
    await act(() => result.current.write.mutateAsync({ density: "compact" }));
    await waitFor(() => expect(result.current.read.preferences.density).toBe("compact"));
    spies.forEach((spy) => spy.mockRestore());
  });

  it("signed out, saves the merged preferences locally", async () => {
    const { prefs, as } = await load();
    const { result } = renderHook(() => ({ read: prefs.usePreferences(), write: prefs.useUpdatePreferences() }), as(null));
    await waitFor(() => expect(result.current.read.isSuccess).toBe(true));
    await act(() => result.current.write.mutateAsync({ density: "compact" }));
    await waitFor(() => expect(result.current.read.preferences.density).toBe("compact"));
    expect(JSON.parse(window.localStorage.getItem(prefs.LOCAL_KEYS.preferences) ?? "{}")).toMatchObject({
      density: "compact",
      defaultRange: "1Y",
    });
  });

  it("rolls the optimistic change back when the save fails", async () => {
    const { fake, prefs, as } = await load();
    const error = { code: "42501" };
    fake.respond((call) => (isWrite(call) ? { error } : { data: { user_id: "u1", density: "comfortable" } }));
    const { result } = renderHook(() => ({ read: prefs.usePreferences(), write: prefs.useUpdatePreferences() }), as("u1"));
    await waitFor(() => expect(result.current.read.isSuccess).toBe(true));
    await expect(act(() => result.current.write.mutateAsync({ density: "compact" }))).rejects.toBe(error);
    await waitFor(() => expect(result.current.read.preferences.density).toBe("comfortable"));
  });

  it("never replaces a saved row that failed to load with the defaults", async () => {
    const { fake, prefs, as } = await load();
    let failing = true;
    fake.respond((call) => {
      if (isWrite(call)) return { data: null };
      return failing
        ? { error: { code: "500", message: "down" } }
        : { data: { user_id: "u1", interests_makes: ["Porsche"], onboarded_at: "2026-01-01T00:00:00Z" } };
    });
    const { result } = renderHook(() => ({ read: prefs.usePreferences(), update: prefs.useUpdatePreferences() }), as("u1"));
    await waitFor(() => expect(result.current.read.isError).toBe(true));

    await act(() => result.current.update.mutateAsync({ defaultRange: "5Y" }).catch(() => undefined));
    expect(fake.calls.filter(isWrite)).toEqual([]);
    expect(result.current.read.isSuccess).toBe(false);

    failing = false;
    const fromDefaults = { interestsMakes: [], layout: { order: [], hidden: [] } };
    await act(() => result.current.update.mutateAsync(fromDefaults).catch(() => undefined));
    expect(fake.calls.filter(isWrite)).toEqual([]);
    await waitFor(() => expect(result.current.read.preferences.interestsMakes).toEqual(["Porsche"]));

    await act(() => result.current.update.mutateAsync({ defaultRange: "5Y" }).then(() => undefined));
    const write = fake.calls.find(isWrite);
    expect(write && argsOf(write, "upsert")?.[0]).toMatchObject({
      interests_makes: ["Porsche"],
      onboarded_at: "2026-01-01T00:00:00Z",
      default_range: "5Y",
    });
  });

  it("refuses a save during the first load and still finishes that load", async () => {
    const { fake, prefs, as } = await load();
    fake.respond((call) => (isWrite(call) ? { error: { code: "500" } } : { data: { user_id: "u1", interests_makes: ["Porsche"] } }));
    const { result } = renderHook(() => ({ read: prefs.usePreferences(), update: prefs.useUpdatePreferences() }), as("u1"));
    expect(result.current.read.isPending).toBe(true);
    await act(() => result.current.update.mutateAsync({ interestsMakes: [] }).catch(() => undefined));
    await waitFor(() => expect(result.current.read.isSuccess).toBe(true));
    expect(result.current.read.preferences.interestsMakes).toEqual(["Porsche"]);
    expect(fake.calls.filter(isWrite)).toEqual([]);
  });

  it("signed out, saves over the local copy even when nothing has read it yet", async () => {
    const { prefs, as } = await load();
    window.localStorage.setItem(prefs.LOCAL_KEYS.preferences, JSON.stringify({ density: "compact" }));
    const { result } = renderHook(() => prefs.useUpdatePreferences(), as(null));
    await act(() => result.current.mutateAsync({ defaultRange: "5Y" }).then(() => undefined));
    expect(JSON.parse(window.localStorage.getItem(prefs.LOCAL_KEYS.preferences) ?? "{}")).toMatchObject({
      density: "compact",
      defaultRange: "5Y",
    });
  });
});

describe("useWatchlists", () => {
  it("maps rows, defaulting malformed slugs to none, and orders by position then name", async () => {
    const { fake, prefs, as } = await load();
    fake.respond(
      byTable({
        user_watchlists: {
          data: [
            { id: 3, name: "Zeta", model_slugs: ["a/b"], position: 1 },
            { id: 2, name: "Alpha", model_slugs: null, position: 1 },
            { id: 1, name: "Watchlist", model_slugs: ["porsche/911"], position: null },
          ],
        },
      }),
    );
    const { result } = renderHook(() => prefs.useWatchlists(), as("u1"));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.watchlists).toEqual([
      { id: "1", name: "Watchlist", modelSlugs: ["porsche/911"], position: 0 },
      { id: "2", name: "Alpha", modelSlugs: [], position: 1 },
      { id: "3", name: "Zeta", modelSlugs: ["a/b"], position: 1 },
    ]);
  });

  it("copies local lists up when the user has none remote, and returns the saved rows", async () => {
    const { fake, prefs, as } = await load();
    window.localStorage.setItem(
      prefs.LOCAL_KEYS.watchlists,
      JSON.stringify([{ id: "local-1", name: "Watchlist", modelSlugs: ["bmw/e30-m3"], position: 0 }]),
    );
    fake.respond((call) =>
      isWrite(call) ? { data: [{ id: "uuid-1", name: "Watchlist", model_slugs: ["bmw/e30-m3"], position: 0 }] } : { data: [] },
    );
    const { result } = renderHook(() => prefs.useWatchlists(), as("u1"));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const insert = fake.calls.find(isWrite) as Call;
    expect(argsOf(insert, "insert")?.[0]).toEqual([{ user_id: "u1", name: "Watchlist", model_slugs: ["bmw/e30-m3"], position: 0 }]);
    expect(result.current.watchlists.map((w) => w.id)).toEqual(["uuid-1"]);
    expect(window.localStorage.getItem(prefs.LOCAL_KEYS.watchlists)).toBeNull();
  });
});

describe("useGarage", () => {
  it("reads numeric columns as numbers and keeps unknown ones null", async () => {
    const { fake, prefs, as } = await load();
    fake.respond(
      byTable({
        user_garage: {
          data: [
            { id: 7, model_slug: "porsche/964", year: "1991", purchase_price: "82000", purchase_date: "2020-05-01", notes: "Matching numbers" },
            { id: 8, model_slug: "bmw/e30-m3", year: null, purchase_price: null, purchase_date: null, notes: null },
          ],
        },
      }),
    );
    const { result } = renderHook(() => prefs.useGarage(), as("u1"));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.garage).toEqual([
      { id: "7", modelSlug: "porsche/964", year: 1991, purchasePrice: 82_000, purchaseDate: "2020-05-01", notes: "Matching numbers" },
      { id: "8", modelSlug: "bmw/e30-m3", year: null, purchasePrice: null, purchaseDate: null, notes: null },
    ]);
  });

  it("signed out, adds and removes a car in local storage", async () => {
    const { prefs, as } = await load();
    const { result } = renderHook(
      () => ({ read: prefs.useGarage(), save: prefs.useSaveGarageCar(), remove: prefs.useDeleteGarageCar() }),
      as(null),
    );
    await waitFor(() => expect(result.current.read.isSuccess).toBe(true));
    await act(() => result.current.save.mutateAsync({ modelSlug: "porsche/964", year: 1991, purchasePrice: null, purchaseDate: null, notes: null }));
    await waitFor(() => expect(result.current.read.garage).toHaveLength(1));
    const stored = JSON.parse(window.localStorage.getItem(prefs.LOCAL_KEYS.garage) ?? "[]");
    expect(stored).toEqual([expect.objectContaining({ modelSlug: "porsche/964", year: 1991 })]);

    await act(() => result.current.remove.mutateAsync(stored[0].id));
    await waitFor(() => expect(result.current.read.garage).toHaveLength(0));
    expect(JSON.parse(window.localStorage.getItem(prefs.LOCAL_KEYS.garage) ?? "null")).toEqual([]);
  });
});

it("does not present a car added to a garage that failed to load as the whole garage", async () => {
  const { fake, prefs, as } = await load();
  fake.respond((call) => (isWrite(call) ? { data: null } : { error: { code: "500" } }));
  const { result, queryClient } = renderHook(() => ({ read: prefs.useGarage(), save: prefs.useSaveGarageCar() }), as("u1"));
  await waitFor(() => expect(result.current.read.isLoadingError).toBe(true));
  const reads = () => fake.calls.filter((call) => call.table === "user_garage" && !isWrite(call)).length;
  const firstReads = reads();
  const car = { id: "new", modelSlug: "bmw/m3", year: null, purchasePrice: null, purchaseDate: null, notes: null };
  await act(() => result.current.save.mutateAsync(car).then(() => undefined));
  await waitFor(() => {
    expect(reads()).toBeGreaterThan(firstReads);
    expect(queryClient.isFetching()).toBe(0);
  });
  expect(queryClient.getQueryCache().getAll().map((query) => [query.state.status, query.state.data])).toEqual([["error", undefined]]);
  expect(fake.calls.some(isWrite)).toBe(true);
});
