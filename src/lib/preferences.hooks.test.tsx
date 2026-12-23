import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { accountServer, isWrite, sessionFor, stubDevice, type MemoryStorage } from "@/test/accounts";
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

let storage: MemoryStorage;
let server: ReturnType<typeof accountServer>;
beforeEach(() => {
  ({ storage } = stubDevice());
  server = accountServer();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const failure = async (run: () => Promise<unknown>) => {
  let caught: unknown;
  await act(() => run().then(() => undefined, (error: unknown) => { caught = error; }));
  return caught;
};

describe("usePreferences", () => {
  it("signed out, reads what was saved locally and never calls the database", async () => {
    const { fake, prefs, as } = await load();
    storage.save("preferences", null, { density: "compact" });
    const { result } = renderHook(() => prefs.usePreferences(), as(null));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.preferences.density).toBe("compact");
    expect(result.current.preferences.defaultRange).toBe("1Y");
    expect(result.current.source).toBe("local");
    expect(fake.calls).toHaveLength(0);
  });

  it("signed out, falls back to the defaults when the saved value is not JSON", async () => {
    const { prefs, as } = await load();
    storage.setItem("borsa.device.preferences.nobody", "{not json");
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
    storage.save("preferences", null, { onboardedAt: "2026-03-01T00:00:00Z" });
    fake.respond(server.respond);
    const { result } = renderHook(() => prefs.usePreferences(), as("u1"));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(server.tables.user_preferences[0]).toMatchObject({ user_id: "u1", onboarded_at: "2026-03-01T00:00:00Z" });
    expect(result.current.preferences.onboardedAt).toBe("2026-03-01T00:00:00Z");
    expect(storage.saved("preferences", null)).toBeNull();
    expect(storage.saved("preferences", "u1")).toBeNull();
  });

  it("does not overwrite an existing row with local preferences", async () => {
    const { fake, prefs, as } = await load();
    storage.save("preferences", null, { density: "compact" });
    fake.respond(byTable({ user_preferences: { data: { user_id: "u1", density: "comfortable" } } }));
    const { result } = renderHook(() => prefs.usePreferences(), as("u1"));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.preferences.density).toBe("comfortable");
    expect(fake.calls.some(isWrite)).toBe(false);
  });

  it("uses local storage when the table is missing, and stops asking for it", async () => {
    const { fake, prefs, as } = await load();
    storage.save("preferences", "u1", { density: "compact" });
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
  it("signed out, keeps working when browser storage throws, and says the save failed", async () => {
    const { prefs, as } = await load();
    const blocked = () => {
      throw new Error("storage blocked");
    };
    for (const method of ["getItem", "setItem", "removeItem"] as const) vi.spyOn(storage, method).mockImplementation(blocked);
    const { result } = renderHook(() => ({ read: prefs.usePreferences(), write: prefs.useUpdatePreferences() }), as(null));
    await waitFor(() => expect(result.current.read.isSuccess).toBe(true));
    expect(result.current.read.preferences).toEqual(prefs.DEFAULT_PREFERENCES);
    expect(await failure(() => result.current.write.mutateAsync({ density: "compact" }))).toEqual(new Error("storage blocked"));
    await waitFor(() => expect(result.current.write.isError).toBe(true));
    expect(result.current.read.preferences).toEqual(prefs.DEFAULT_PREFERENCES);
  });

  it("signed out, saves the merged preferences locally", async () => {
    const { prefs, as } = await load();
    const { result } = renderHook(() => ({ read: prefs.usePreferences(), write: prefs.useUpdatePreferences() }), as(null));
    await waitFor(() => expect(result.current.read.isSuccess).toBe(true));
    await act(() => result.current.write.mutateAsync({ density: "compact" }));
    await waitFor(() => expect(result.current.read.preferences.density).toBe("compact"));
    expect(storage.saved("preferences", null)).toMatchObject({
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
    server.tables.user_preferences = [{ user_id: "u1", interests_makes: ["Porsche"], onboarded_at: "2026-01-01T00:00:00Z" }];
    fake.respond((call) => {
      return failing && !isWrite(call) ? { error: { code: "500", message: "down" } } : server.respond(call);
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
    expect(fake.calls.filter(isWrite)).toHaveLength(1);
    expect(server.tables.user_preferences[0]).toMatchObject({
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
    storage.save("preferences", null, { density: "compact" });
    const { result } = renderHook(() => prefs.useUpdatePreferences(), as(null));
    await act(() => result.current.mutateAsync({ defaultRange: "5Y" }).then(() => undefined));
    expect(storage.saved("preferences", null)).toMatchObject({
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
    storage.save("watchlists", null, [{ id: "local-1", name: "Watchlist", modelSlugs: ["bmw/e30-m3"], position: 0 }]);
    fake.respond(server.respond);
    const { result } = renderHook(() => prefs.useWatchlists(), as("u1"));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(server.tables.user_watchlists).toEqual([
      expect.objectContaining({ user_id: "u1", name: "Watchlist", model_slugs: ["bmw/e30-m3"], position: 0 }),
    ]);
    expect(result.current.watchlists.map((w) => w.id)).toEqual(["local-1"]);
    expect(storage).toHaveLength(0);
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
    await act(() => result.current.save.mutateAsync({ id: "new", modelSlug: "porsche/964", year: 1991, purchasePrice: null, purchaseDate: null, notes: null }));
    await waitFor(() => expect(result.current.read.garage).toHaveLength(1));
    expect(storage.saved("garage", null)).toEqual([expect.objectContaining({ modelSlug: "porsche/964", year: 1991 })]);

    await act(() => result.current.remove.mutateAsync("new"));
    await waitFor(() => expect(result.current.read.garage).toHaveLength(0));
    expect(storage.saved("garage", null)).toEqual([]);
  });
});

it("does not present a car added to a garage that failed to load as the whole garage", async () => {
  const { fake, prefs, as } = await load();
  fake.respond((call) => (isWrite(call) ? server.respond(call) : { error: { code: "500" } }));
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

describe("what is on the device", () => {
  const OLD = {
    "borsa.prefs.v1": { budget: "a-private", onboardedAt: "2026-01-01" },
    "borsa.watchlists.v1": [{ id: "old", name: "a-private", modelSlugs: [], position: 1 }],
    "borsa.garage.v1": [{ id: "old", modelSlug: "bmw/m3", year: null, purchasePrice: null, purchaseDate: null, notes: "a-private" }],
  };
  const everything = (prefs: typeof import("@/lib/preferences")) => () => ({
    prefs: prefs.usePreferences(),
    lists: prefs.useWatchlists(),
    garage: prefs.useGarage(),
  });

  it.each([null, "b"])("sets records without an owner aside from %s and keeps them", async (id) => {
    for (const [key, value] of Object.entries(OLD)) storage.setItem(key, JSON.stringify(value));
    const { fake, prefs, as } = await load();
    for (const answer of [server.respond, () => ({ error: MISSING })]) {
      fake.respond(answer);
      const view = renderHook(everything(prefs), as(id));
      await waitFor(() => expect(Object.values(view.result.current).every((query) => query.isSuccess)).toBe(true));
      const { prefs: settings, lists, garage } = view.result.current;
      expect([settings.preferences.budget, lists.watchlists, garage.garage]).toEqual([null, [], []]);
      view.unmount();
    }
    expect(JSON.stringify(server.tables)).not.toContain("a-private");
    for (const [key, value] of Object.entries(OLD)) expect(storage.getItem(key)).toBe(JSON.stringify(value));
  });

  const car = (id: string) => ({ id, modelSlug: "bmw/m3", year: 1990, purchasePrice: 1, purchaseDate: null, notes: "mine" });
  const shelf = (id: string) => ({ id, name: `List ${id}`, modelSlugs: ["bmw/m3"], position: 1 });

  it("moves settings, lists and cars made without an account to the first account only", async () => {
    storage.save("preferences", null, { budget: "50-100k" });
    storage.save("watchlists", null, [shelf("l1")]);
    storage.save("garage", null, [car("c1")]);
    server.tables.user_garage = [{ id: "c0", user_id: "a", model_slug: "honda/s2000" }];
    const { fake, prefs, as } = await load();
    fake.respond(server.respond);
    for (const id of ["a", "b"]) {
      const view = renderHook(everything(prefs), as(id));
      await waitFor(() => expect(Object.values(view.result.current).every((query) => query.isSuccess)).toBe(true));
      const { prefs: settings, lists, garage } = view.result.current;
      expect([settings.preferences.budget, lists.watchlists.map((l) => l.id), garage.garage.map((c) => c.id)]).toEqual(
        id === "a" ? ["50-100k", ["l1"], ["c0", "c1"]] : [null, [], []],
      );
      view.unmount();
    }
    expect(storage).toHaveLength(0);
  });

  it.each(["preferences", "watchlists", "garage"] as const)("keeps %s the server did not return", async (store) => {
    const value = { preferences: { budget: "50-100k" }, watchlists: [shelf("l1")], garage: [car("c1")] }[store];
    storage.save(store, null, value);
    const { fake, prefs, as } = await load();
    fake.respond((call) => (isWrite(call) ? { data: [] } : server.respond(call)));
    const use = { preferences: prefs.usePreferences, watchlists: prefs.useWatchlists, garage: prefs.useGarage }[store];
    const view = renderHook(() => use(), as("a"));
    await waitFor(() => expect(view.result.current.isLoadingError).toBe(true));
    expect(storage.saved(store, "a")).toEqual(value);
    fake.respond(server.respond);
    act(() => void view.queryClient.invalidateQueries());
    await waitFor(() => expect(view.result.current.isSuccess).toBe(true));
    expect(server.tables[`user_${store}`]).toHaveLength(1);
    expect(storage).toHaveLength(0);
    view.unmount();
  });

  it("keeps only the car the server did not store", async () => {
    storage.save("garage", "a", [car("c1"), car("c2")]);
    const { fake, prefs, as } = await load();
    server.intercept = (call) => {
      if (!isWrite(call)) return undefined;
      const reply = server.handle(call);
      server.tables.user_garage = server.tables.user_garage.filter((row) => row.id !== "c2");
      return reply;
    };
    fake.respond(server.respond);
    const view = renderHook(() => prefs.useGarage(), as("a"));
    await waitFor(() => expect(view.result.current.isLoadingError).toBe(true));
    expect(storage.saved("garage", "a")).toEqual([car("c2")]);
    view.unmount();
  });

  it("keeps settings on the device when another device created the account's row first", async () => {
    storage.save("preferences", "a", { budget: "50-100k" });
    const { fake, prefs, as } = await load();
    server.intercept = (call) => {
      if (isWrite(call)) server.tables.user_preferences = [{ user_id: "a", budget: "phone" }];
      return undefined;
    };
    fake.respond(server.respond);
    const view = renderHook(() => prefs.usePreferences(), as("a"));
    await waitFor(() => expect(view.result.current.isSuccess).toBe(true));
    expect(view.result.current.preferences.budget).toBe("phone");
    expect(server.tables.user_preferences).toEqual([expect.objectContaining({ budget: "phone" })]);
    expect(storage.saved("preferences", "a")).toEqual({ budget: "50-100k" });
    view.unmount();
  });

  it.each(["preferences", "garage", "watchlists"] as const)("fails a save of %s that a full device could not store", async (store) => {
    storage.save("preferences", null, { budget: "50-100k" });
    const { prefs, as } = await load();
    const view = renderHook(
      () => ({ all: everything(prefs)(), prefs: prefs.useUpdatePreferences(), car: prefs.useSaveGarageCar(), list: prefs.useSaveWatchlist() }),
      as(null),
    );
    await waitFor(() => expect(view.result.current.all.garage.isSuccess).toBe(true));
    storage.fill();
    const save = {
      preferences: () => view.result.current.prefs.mutateAsync({ budget: "75-200k", uses: ["buying"] }),
      garage: () => view.result.current.car.mutateAsync(car("c1")),
      watchlists: () => view.result.current.list.mutateAsync({ id: "l1", name: "New", position: 1 }),
    }[store];
    expect(await failure(save)).toEqual(new Error("Quota exceeded"));
    const { prefs: settings, lists, garage } = view.result.current.all;
    expect([settings.preferences.budget, lists.watchlists, garage.garage]).toEqual(["50-100k", [], []]);
    view.unmount();
  });

  it("keeps both cars two signed-out tabs add at once", async () => {
    const first = await load();
    const one = renderHook(() => first.prefs.useSaveGarageCar(), first.as(null));
    const second = await load();
    const two = renderHook(() => second.prefs.useSaveGarageCar(), second.as(null));
    await act(async () => {
      await Promise.all([one.result.current.mutateAsync(car("c1")), two.result.current.mutateAsync(car("c2"))]);
    });
    expect(storage.saved("garage", null)).toEqual([car("c1"), car("c2")]);
    one.unmount();
    two.unmount();
  });
});

it("does not take an empty answer meant for another account as empty settings, lists or garage", async () => {
  const { fake, prefs, as } = await load();
  fake.signIn("b");
  fake.respond((call) => ({ data: call.table === "user_preferences" ? null : [] }));
  const view = renderHook(() => [prefs.usePreferences(), prefs.useWatchlists(), prefs.useGarage()].map((q) => q.isLoadingError), as("a"));
  await waitFor(() => expect(view.result.current).toEqual([true, true, true]));
  view.unmount();
  fake.reset();
});

describe("saves that change one thing", () => {
  it("leaves settings another device changed alone", async () => {
    server = accountServer({ user_preferences: [{ user_id: "a", budget: "old", density: "comfortable" }] });
    const { fake, prefs, as } = await load();
    fake.respond(server.respond);
    const view = renderHook(() => ({ read: prefs.usePreferences(), save: prefs.useUpdatePreferences() }), as("a"));
    await waitFor(() => expect(view.result.current.read.isSuccess).toBe(true));
    server.edit("user_preferences", "a", { budget: "phone" });
    await act(async () => void (await view.result.current.save.mutateAsync({ density: "compact" })));
    expect(server.tables.user_preferences[0]).toMatchObject({ budget: "phone", density: "compact" });
    await waitFor(() => expect(view.result.current.read.preferences).toMatchObject({ budget: "phone", density: "compact" }));
    view.unmount();
  });

  it("adds to and renames a named list as it is now, not as it was loaded", async () => {
    server = accountServer({ user_watchlists: [{ id: "l1", user_id: "a", name: "Old", model_slugs: ["one"], position: 1 }] });
    const { fake, prefs, as } = await load();
    fake.respond(server.respond);
    const view = renderHook(() => ({ read: prefs.useWatchlists(), save: prefs.useSaveWatchlist() }), as("a"));
    await waitFor(() => expect(view.result.current.read.isSuccess).toBe(true));
    let once = true;
    server.intercept = (call) => {
      if (once && isWrite(call)) {
        once = false;
        server.edit("user_watchlists", "l1", { model_slugs: ["one", "phone"] });
      }
      return undefined;
    };
    await act(async () => void (await view.result.current.save.mutateAsync({ id: "l1", stars: { two: true } })));
    await act(async () => void (await view.result.current.save.mutateAsync({ id: "l1", name: "New" })));
    expect(server.tables.user_watchlists[0]).toMatchObject({ name: "New", model_slugs: ["one", "phone", "two"] });
    server.tables.user_watchlists = [];
    expect(await failure(() => view.result.current.save.mutateAsync({ id: "l1", name: "Back" }))).toEqual(new Error("That watchlist no longer exists"));
    expect(server.tables.user_watchlists).toEqual([]);
    view.unmount();
  });
});

it("shows server rows and keeps conflicting device contents across reloads", async () => {
  const car = { id: "c", modelSlug: "x", notes: "new" };
  const list = { id: "l", name: "List", position: 1, modelSlugs: ["new"] };
  storage.save("garage", "a", [car, { id: "same", modelSlug: "x", purchasePrice: 100 }]);
  storage.save("watchlists", "a", [list, { ...list, id: "same" }]);
  server.tables.user_garage = [
    { id: "c", user_id: "a", model_slug: "x", notes: "old" },
    { id: "same", user_id: "a", model_slug: "x", purchase_price: "100", notes: null },
  ];
  server.tables.user_watchlists = ["l", "same"].map((id) => ({
    id, user_id: "a", name: "List", position: "1", model_slugs: [id === "l" ? "old" : "new"],
  }));
  for (let i = 0; i < 2; i++) {
    const { fake, prefs, as } = await load();
    fake.respond(server.respond);
    const view = renderHook(() => ({ cars: prefs.useGarage(), lists: prefs.useWatchlists() }), as("a"));
    await waitFor(() => expect(view.result.current.cars.isSuccess && view.result.current.lists.isSuccess).toBe(true));
    expect(view.result.current.cars.garage[0].notes).toBe("old");
    expect(view.result.current.lists.watchlists[0].modelSlugs).toEqual(["old"]);
    expect([storage.saved("garage", "a"), storage.saved("watchlists", "a")]).toEqual([null, null]);
    expect([storage.saved("garage.conflict", "a"), storage.saved("watchlists.conflict", "a")]).toEqual([[car], [list]]);
    view.unmount();
  }
});

it.each(["garage", "watchlists"] as const)("rejects null %s but accepts empty rows", async (store) => {
  const { fake, prefs, as } = await load();
  fake.respond(() => ({ data: null }));
  const use = store === "garage" ? prefs.useGarage : prefs.useWatchlists;
  const view = renderHook(() => use(), as("a"));
  await waitFor(() => expect(view.result.current.isLoadingError).toBe(true));
  fake.respond(server.respond);
  await act(async () => { await view.result.current.refetch(); });
  await waitFor(() => expect(view.result.current.value).toEqual([]));
  view.unmount();
});

it.each(["garage", "watchlists"] as const)("confirms zero-row %s deletes only after seeing absence", async (store) => {
  const { fake, prefs, as } = await load();
  const table = `user_${store}`;
  server.tables[table] = [{ user_id: "a", id: "one", model_slug: "x", name: "One" }];
  fake.respond(server.respond);
  const useRead = store === "garage" ? prefs.useGarage : prefs.useWatchlists;
  const useRemove = store === "garage" ? prefs.useDeleteGarageCar : prefs.useDeleteWatchlist;
  const view = renderHook(() => ({ read: useRead(), remove: useRemove() }), as("a"));
  await waitFor(() => expect(view.result.current.read.value).toHaveLength(1));
  fake.respond((call) => isWrite(call) ? { data: [] } : { error: new Error("Offline") });
  const remove = () => view.result.current.remove.mutateAsync("one");
  expect(await failure(remove)).toEqual(new Error("Offline"));
  await waitFor(() => expect(view.result.current.read.value).toHaveLength(1));
  fake.respond((call) => isWrite(call) ? { data: [] } : server.handle(call));
  expect(await failure(remove)).toBeInstanceOf(Error);
  server.tables[table] = [];
  await act(async () => { await remove(); });
  await waitFor(() => expect(view.result.current.read.value).toEqual([]));
  view.unmount();
});

it("does not bring back a deleted car whose device copy differed", async () => {
  storage.save("garage", "a", [{ id: "c", modelSlug: "x", notes: "new" }]);
  server.tables.user_garage = [{ id: "c", user_id: "a", model_slug: "x", notes: "old" }];
  const { fake, prefs, as } = await load();
  fake.respond(server.respond);
  const view = renderHook(() => ({ read: prefs.useGarage(), remove: prefs.useDeleteGarageCar() }), as("a"));
  await waitFor(() => expect(view.result.current.read.garage).toHaveLength(1));
  await act(async () => { await view.result.current.remove.mutateAsync("c"); });
  await act(async () => { await view.result.current.read.refetch(); });
  expect(server.tables.user_garage).toEqual([]);
  await waitFor(() => expect(view.result.current.read.garage).toEqual([]));
  view.unmount();
});

it("does not upload a conflicting copy again after another device deletes the row", async () => {
  storage.save("garage", "a", [{ id: "c", modelSlug: "x", notes: "new" }]);
  storage.save("watchlists", "a", [{ id: "extra", name: "Watchlist", position: 0, modelSlugs: ["unstarred"] }]);
  server.tables.user_garage = [{ id: "c", user_id: "a", model_slug: "x", notes: "old" }];
  server.tables.user_watchlists = [{ id: "extra", user_id: "a", name: "Watchlist", position: 0, model_slugs: [] }];
  const { fake, prefs, as } = await load();
  fake.respond(server.respond);
  const view = renderHook(() => ({ cars: prefs.useGarage(), lists: prefs.useWatchlists() }), as("a"));
  await waitFor(() => expect(view.result.current.cars.isSuccess && view.result.current.lists.isSuccess).toBe(true));
  server.tables.user_garage = [];
  server.tables.user_watchlists = [];
  await act(async () => { await Promise.all([view.result.current.cars.refetch(), view.result.current.lists.refetch()]); });
  expect(server.tables).toMatchObject({ user_garage: [], user_watchlists: [] });
  await waitFor(() => expect([view.result.current.cars.garage, view.result.current.lists.watchlists]).toEqual([[], []]));
  view.unmount();
});

it.each(["model_slugs", "name", "position"])("does not edit a watchlist that came back without its %s", async (column) => {
  const row = { id: "l", user_id: "a", name: "Mine", position: 1, model_slugs: ["kept"] };
  server = accountServer({ user_watchlists: [row] });
  const { fake, prefs, as } = await load();
  fake.respond((call) => (isWrite(call) ? server.handle(call) : { data: [{ ...server.tables.user_watchlists[0], [column]: undefined }] }));
  const view = renderHook(() => ({ read: prefs.useWatchlists(), save: prefs.useSaveWatchlist() }), as("a"));
  await waitFor(() => expect(view.result.current.read.isSuccess).toBe(true));
  expect(await failure(() => view.result.current.save.mutateAsync({ id: "l", stars: { added: true } }))).toBeInstanceOf(Error);
  expect(server.tables.user_watchlists[0]).toMatchObject(row);
  view.unmount();
});
