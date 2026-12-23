import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/lib/queryKeys";
import { accountServer, isWrite, openTab, stubDevice, type MemoryStorage } from "@/test/accounts";
import { argsOf, supabaseFake } from "@/test/supabaseFake";
import { waitFor } from "@/test/renderHook";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));

let storage: MemoryStorage;
let server: ReturnType<typeof accountServer>;
let failing: Set<string>;

const list = (user_id: string, model_slugs: string[], id = `list-${user_id}`) => ({ id, user_id, name: "Watchlist", model_slugs, position: 0 });

beforeEach(() => {
  supabaseFake.reset();
  ({ storage } = stubDevice());
  failing = new Set();
  server = accountServer({ user_watchlists: [list("a", ["remote/a"]), list("b", ["remote/b"])] });
  server.intercept = (call) =>
    !isWrite(call) && failing.has(String(argsOf(call, "eq")?.[1])) ? { error: { code: "500" } } : undefined;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function open(userId: string | null) {
  const seen: string[] = [];
  let setWatched: typeof import("@/lib/watchlist").setWatched = async () => {};
  const tab = await openTab(server, userId, async () => {
    const watchlist = await import("@/lib/watchlist");
    const { useAuth } = await import("@/lib/useAuth");
    const { useDefaultWatchlistSync } = await import("@/hooks/use-default-watchlist-sync");
    setWatched = watchlist.setWatched;
    return () => {
      useDefaultWatchlistSync();
      const ids = watchlist.useWatchlist();
      seen.push(...ids);
      return { ids, owner: useAuth().session?.user.id ?? null };
    };
  });
  await tab.settle();
  const set = (watched: boolean, ids: string[]) =>
    act(() => ids.forEach((id) => void setWatched(tab.result.current.owner, id, watched)));
  return {
    ...tab,
    seen,
    ids: () => tab.result.current.ids,
    set,
    star: (...ids: string[]) => {
      set(true, ids);
      return tab.settle();
    },
    unstar: (...ids: string[]) => {
      set(false, ids);
      return tab.settle();
    },
    refresh: async () => {
      act(() => void tab.queryClient.invalidateQueries());
      await tab.settle();
    },
  };
}

describe("stars and their account", () => {
  it("adds device stars to the account's list, then keeps saving changes", async () => {
    storage.save("stars", null, { "bmw/e30-m3": true });
    const view = await open("a");
    expect(view.ids()).toEqual(["remote/a", "bmw/e30-m3"]);
    expect(server.stars("a")).toEqual([["remote/a", "bmw/e30-m3"]]);
    await view.star("ferrari/355");
    await view.unstar("bmw/e30-m3");
    expect(view.ids()).toEqual(["remote/a", "ferrari/355"]);
    expect(server.tables.user_watchlists[0]).toMatchObject({ id: "list-a", name: "Watchlist", model_slugs: ["remote/a", "ferrari/355"] });
    expect(storage.saved("stars", "a")).toBeNull();
    view.unmount();
  });

  it.each([
    ["without an owner marker", undefined],
    ["marked as account A's", "a"],
    ["marked as account B's", "b"],
  ])("sets stars from the old format aside when %s", async (_name, marker) => {
    storage.setItem("borsa.watchlist.v1", '["private/a"]');
    if (marker) storage.setItem("borsa.watchlist.owner.v1", marker);
    failing.add("a");
    for (const id of [null, "a", "b"]) {
      const view = await open(id);
      await view.star("mine/x");
      await view.unstar("mine/x");
      expect(view.seen).not.toContain("private/a");
      view.unmount();
    }
    expect(JSON.stringify(server.tables)).not.toContain("private/a");
    expect(storage.getItem("borsa.watchlist.v1")).toBe('["private/a"]');
    expect(storage.getItem("borsa.watchlist.owner.v1")).toBe(marker ?? null);
  });

  it("ignores a record whose owner is not the account asking", async () => {
    const record = JSON.stringify({ owner: "a", value: { "private/a": true } });
    storage.setItem("borsa.device.stars.b", record);
    const view = await open("b");
    expect(view.seen).not.toContain("private/a");
    expect(server.stars("b")).toEqual([["remote/b"]]);
    view.unmount();
  });

  it("hides account A's waiting stars when B's list fails to load, and saves B's own later", async () => {
    storage.save("stars", "a", { "private/a": true });
    failing.add("b");
    const view = await open("b");
    expect(view.seen).toEqual([]);
    await view.star("mine/b");
    expect(view.ids()).toEqual(["mine/b"]);
    view.unmount();

    failing.clear();
    const again = await open("b");
    expect(again.ids()).toEqual(["remote/b", "mine/b"]);
    expect(server.stars("b")).toEqual([["remote/b", "mine/b"]]);
    expect(server.stars("a")).toEqual([["remote/a"]]);
    again.unmount();
  });

  it("keeps each account's own stars through sign-out, switching and a reload", async () => {
    failing.add("a").add("b");
    const view = await open("a");
    await view.star("mine/a");
    await view.switchTo(null);
    expect(view.ids()).toEqual([]);
    await view.switchTo("b");
    expect(view.ids()).toEqual([]);
    await view.star("mine/b");
    await view.switchTo("a");
    expect(view.ids()).toEqual(["mine/a"]);
    view.unmount();

    const reloaded = await open("b");
    expect(reloaded.ids()).toEqual(["mine/b"]);
    reloaded.unmount();
  });

  it("finishes a save for the account that starred when the account changes during it", async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    server.intercept = (call) => (isWrite(call) ? held.then(() => server.handle(call)) : undefined);
    const view = await open("a");
    view.set(true, ["mine/a"]);
    await waitFor(() => expect(view.queryClient.isMutating()).toBe(1));
    const switched = view.switchTo("b");
    release();
    await switched;
    expect(view.ids()).toEqual(["remote/b"]);
    expect(server.stars("a")).toEqual([["remote/a", "mine/a"]]);
    expect(server.stars("b")).toEqual([["remote/b"]]);
    view.unmount();
  });
});

describe("a request the server answers for another account", () => {
  const asSignedIn = (id: string) => {
    supabaseFake.signIn(id);
    server.intercept = (call) => (!isWrite(call) && argsOf(call, "eq")?.[1] !== id ? { data: [] } : undefined);
  };

  it("keeps a waiting unstar and does not take the empty answer as A's list", async () => {
    const view = await open("a");
    asSignedIn("b");
    await view.unstar("remote/a");
    expect(storage.saved("stars", "a")).toEqual({ "remote/a": false });
    expect(view.queryClient.getQueryData(queryKeys.watchlists("a"))).toMatchObject({ value: [{ modelSlugs: ["remote/a"] }] });
    view.unmount();

    asSignedIn("a");
    const back = await open("a");
    expect(back.ids()).toEqual([]);
    expect(server.stars("a")).toEqual([[]]);
    back.unmount();
  });
});

describe("claiming device stars", () => {
  it("gives them to the first account only", async () => {
    const device = await open(null);
    await device.star("one", "two", "gone");
    await device.unstar("gone");
    expect(device.ids()).toEqual(["one", "two"]);
    expect(device.fake.calls).toEqual([]);
    device.unmount();

    const view = await open("a");
    expect(view.ids()).toEqual(["remote/a", "one", "two"]);
    await view.switchTo("b");
    expect(view.ids()).toEqual(["remote/b"]);
    view.unmount();
  });

  it("lets only one of two tabs claiming at once have them", async () => {
    storage.save("stars", null, { "device/x": true });
    const { claimStars: forA } = await import("@/lib/watchlist");
    vi.resetModules();
    const { claimStars: forB } = await import("@/lib/watchlist");
    await Promise.all([forA("a"), forB("b")]);
    expect(storage.saved("stars", "a")).toEqual({ "device/x": true });
    expect(storage.saved("stars", "b")).toBeNull();
    expect(storage.saved("stars", null)).toBeNull();
  });

  it("rereads them once it holds the lock", async () => {
    storage.save("stars", null, { "device/x": true });
    const { claimStars } = await import("@/lib/watchlist");
    const claim = navigator.locks.request("borsa.device", () => storage.save("stars", null, { "device/y": true }));
    await Promise.all([claim, claimStars("a")]);
    expect(storage.saved("stars", "a")).toEqual({ "device/y": true });
  });

  it("leaves them unclaimed in a browser without locks", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    Reflect.deleteProperty(navigator, "locks");
    storage.save("stars", null, { "device/x": true });
    const view = await open("a");
    await view.star("mine/a");
    expect(server.stars("a")).toEqual([["remote/a", "mine/a"]]);
    expect(storage.saved("stars", null)).toEqual({ "device/x": true });
    expect(logged.mock.calls.flat()).not.toContain("[device.claim]");
    view.unmount();
  });

  it.each(["signs in as b", "stars another car first"])("does not reuse stars another tab claimed for A when it %s", async (step) => {
    storage.save("stars", null, { "private/a": true });
    const stale = await open(null);
    expect(stale.ids()).toEqual(["private/a"]);
    const other = await open("a");
    expect(other.ids()).toEqual(["remote/a", "private/a"]);
    other.unmount();

    const added = step === "signs in as b" ? [] : ["mine/b"];
    for (const id of added) await stale.star(id);
    await stale.switchTo("b");
    expect(stale.ids()).toEqual(["remote/b", ...added]);
    expect(server.stars("b")).toEqual([["remote/b", ...added]]);
    stale.unmount();
  });

  it("keeps them on the device when storage is too full to record an owner", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    storage.save("stars", null, { "device/x": true });
    storage.fill();
    const stale = await open("long-account-name");
    expect(stale.ids()).toEqual([]);
    expect(server.stars("long-account-name")).toEqual([]);
    expect(storage.saved("stars", null)).toEqual({ "device/x": true });
    await stale.switchTo(null);
    storage.free();
    const other = await open("a");
    expect(other.ids()).toEqual(["remote/a", "device/x"]);
    other.unmount();
    await stale.switchTo("b");
    expect(stale.ids()).toEqual(["remote/b"]);
    expect(server.stars("b")).toEqual([["remote/b"]]);
    stale.unmount();
  });
});

describe("one default list", () => {
  it("creates one when two tabs star their first cars at once", async () => {
    server.tables.user_watchlists = [];
    const first = await open("a");
    const second = await open("a");
    first.set(true, ["one", "two"]);
    second.set(true, ["three"]);
    await first.settle();
    await second.settle();
    await first.refresh();
    expect(server.tables.user_watchlists).toHaveLength(1);
    expect([...first.ids()].sort()).toEqual(["one", "three", "two"]);
    expect(server.stars("a").flat().sort()).toEqual(["one", "three", "two"]);
    first.unmount();
    second.unmount();
  });

  it("creates one when two devices star their first cars at once", async () => {
    server.tables.user_watchlists = [];
    const { saveStars } = await import("@/lib/preferences");
    supabaseFake.respond(server.respond);
    const results = await Promise.allSettled([saveStars("a", { one: true }), saveStars("a", { two: true })]);
    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(server.stars("a")).toHaveLength(1);
  });

  it("settles two existing lists into one without losing a star", async () => {
    server.tables.user_watchlists.push({ ...list("a", ["remote/a", "other/device"], "second"), updated_at: "t9" });
    const view = await open("a");
    expect(view.ids()).toEqual(["remote/a", "other/device"]);
    expect(server.stars("a")).toEqual([["remote/a", "other/device"]]);
    expect(server.stars("b")).toEqual([["remote/b"]]);
    view.unmount();
  });

  it("keeps the second list when an old tab adds to it while the two are merged", async () => {
    server.tables.user_watchlists.push({ ...list("a", ["two"], "second"), updated_at: "t9" });
    let once = true;
    server.intercept = (call) => {
      if (once && call.ops.some(([op]) => op === "update")) {
        once = false;
        const reply = server.handle(call);
        server.edit("user_watchlists", "second", { model_slugs: ["two", "late"] });
        return reply;
      }
    };
    const view = await open("a");
    expect(view.ids()).toEqual(["remote/a", "two", "late"]);
    expect(server.stars("a").flat()).toContain("late");
    view.unmount();
  });
});

describe("the account's list and waiting stars", () => {
  it("keeps a star another device added, whether or not this one has refreshed", async () => {
    const view = await open("a");
    server.edit("user_watchlists", "list-a", { model_slugs: ["remote/a", "phone/one"] });
    await view.refresh();
    expect(view.ids()).toEqual(["remote/a", "phone/one"]);
    server.edit("user_watchlists", "list-a", { model_slugs: ["remote/a", "phone/one", "phone/two"] });
    await view.star("mine/a");
    expect(view.ids()).toEqual(["remote/a", "phone/one", "phone/two", "mine/a"]);
    expect(server.stars("a")).toEqual([["remote/a", "phone/one", "phone/two", "mine/a"]]);
    view.unmount();
  });

  it("reads again when the list changes between its read and its write", async () => {
    const view = await open("a");
    let once = true;
    server.intercept = (call) => {
      if (once && isWrite(call)) {
        once = false;
        server.edit("user_watchlists", "list-a", { model_slugs: ["remote/a", "phone/one"] });
      }
      return undefined;
    };
    await view.star("mine/a");
    expect(server.stars("a")).toEqual([["remote/a", "phone/one", "mine/a"]]);
    view.unmount();
  });

  it("does not bring back a star another device removed", async () => {
    const view = await open("a");
    server.edit("user_watchlists", "list-a", { model_slugs: [] });
    await view.star("mine/a");
    expect(view.ids()).toEqual(["mine/a"]);
    expect(server.stars("a")).toEqual([["mine/a"]]);
    view.unmount();
  });

  it("shows and saves the stars two tabs of one account make", async () => {
    const first = await open("a");
    const second = await open("a");
    await second.star("tab/two");
    await first.star("tab/one");
    await second.settle();
    expect(first.ids()).toEqual(["remote/a", "tab/two", "tab/one"]);
    expect(second.ids()).toEqual(["remote/a", "tab/two", "tab/one"]);
    await first.unstar("tab/two");
    expect(first.ids()).toEqual(["remote/a", "tab/one"]);
    expect(server.stars("a")).toEqual([["remote/a", "tab/one"]]);
    first.unmount();
    second.unmount();
  });

  it("keeps a star whose save failed and sends it with the next one", async () => {
    const view = await open("a");
    server.intercept = (call) => (isWrite(call) ? { error: { code: "500" } } : undefined);
    await view.star("mine/one");
    expect(view.ids()).toEqual(["remote/a", "mine/one"]);
    expect(storage.saved("stars", "a")).toEqual({ "mine/one": true });
    expect(view.queryClient.getQueryData(queryKeys.watchlists("a"))).toMatchObject({ value: [{ modelSlugs: ["remote/a"] }] });
    server.intercept = () => undefined;
    await view.star("mine/two");
    expect(server.stars("a")).toEqual([["remote/a", "mine/one", "mine/two"]]);
    expect(storage.saved("stars", "a")).toBeNull();
    view.unmount();
  });

  it("keeps a star when the server answers a save without the stored row", async () => {
    const view = await open("a");
    server.intercept = (call) => (isWrite(call) ? { data: [] } : undefined);
    await view.star("mine/one");
    expect(storage.saved("stars", "a")).toEqual({ "mine/one": true });
    view.unmount();
  });

  it("saves a star removed again while its first save was under way", async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    const view = await open("a");
    server.intercept = (call) => (isWrite(call) ? held.then(() => server.handle(call)) : undefined);
    view.set(true, ["mine/a"]);
    await waitFor(() => expect(view.fake.calls.some(isWrite)).toBe(true));
    view.set(false, ["mine/a"]);
    expect(view.ids()).toEqual(["remote/a"]);
    release();
    await view.settle();
    expect(view.ids()).toEqual(["remote/a"]);
    expect(server.stars("a")).toEqual([["remote/a"]]);
    view.unmount();
  });

  it("keeps saving stars after a background refresh fails", async () => {
    const view = await open("a");
    failing.add("a");
    await view.refresh();
    expect(view.ids()).toEqual(["remote/a"]);
    failing.clear();
    await view.star("mine/a");
    expect(server.stars("a")).toEqual([["remote/a", "mine/a"]]);
    view.unmount();
  });

  it("still saves to the account when the device's storage is full", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    storage.fill();
    const view = await open("a");
    await view.star("mine/a");
    expect(view.ids()).toEqual(["remote/a", "mine/a"]);
    expect(server.stars("a")).toEqual([["remote/a", "mine/a"]]);
    view.unmount();
  });
});

it("keeps the original when all claim writes fail", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  storage.save("stars", null, { private: true });
  vi.spyOn(storage, "setItem").mockImplementation(() => { throw new Error("Full"); });
  const { claimStars } = await import("@/lib/watchlist");
  await claimStars("a");
  expect(storage.saved("stars", null)).toEqual({ private: true });
  expect(storage.saved("stars", "a")).toBeNull();
});

it("reserves an interrupted claim for the first owner", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  storage.save("stars", null, { private: true });
  vi.spyOn(storage, "removeItem").mockImplementationOnce(() => { throw new Error("Interrupted"); });
  const { claimStars } = await import("@/lib/watchlist");
  await claimStars("a");
  expect(storage.saved("stars", "a")).toEqual({ private: true });
  vi.resetModules();
  const next = await import("@/lib/watchlist");
  expect(next.readStars(null)).toEqual({});
  await next.claimStars("b");
  expect(next.readStars("b")).toEqual({});
  expect(next.readStars("a")).toEqual({ private: true });
});

it.each([true, false])("rechecks pending stars after a delayed read with locks %s", async (locks) => {
  if (!locks) Reflect.deleteProperty(navigator, "locks");
  const view = await open("a");
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  let reading = false;
  server.intercept = (call) => {
    if (isWrite(call)) return;
    reading = true;
    return held.then(() => server.handle(call));
  };
  view.set(true, ["stale"]);
  await waitFor(() => expect(reading && view.queryClient.isMutating()).toBe(1));
  act(() => storage.removeItem("borsa.device.stars.a"));
  release();
  await view.settle();
  expect(server.stars("a")).toEqual([["remote/a"]]);
  view.unmount();
});

it("serializes sync across tabs without blocking device edits", async () => {
  const one = await open("a");
  const two = await open("a");
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  let writes = 0;
  server.intercept = (call) => {
    if (isWrite(call)) {
      writes++;
      return held.then(() => server.handle(call));
    }
  };
  one.set(true, ["shared"]);
  await waitFor(() => expect(writes).toBeGreaterThan(0));
  two.set(false, ["shared"]);
  await waitFor(() => expect(storage.saved("stars", "a")).toEqual({ shared: false }));
  const concurrent = writes;
  release();
  await one.settle();
  await two.settle();
  expect(concurrent).toBe(1);
  expect(server.stars("a")).toEqual([["remote/a"]]);
  one.unmount();
  two.unmount();
});

it("retains an unstar on a null collection", async () => {
  const view = await open("a");
  server.intercept = () => ({ data: null });
  await view.unstar("remote/a");
  expect(storage.saved("stars", "a")).toEqual({ "remote/a": false });
  view.unmount();
});

it("retries an unstar when a duplicate changed before deletion", async () => {
  const view = await open("a");
  server.tables.user_watchlists.push({ ...list("a", ["remote/a"], "extra"), updated_at: "old" });
  let once = true;
  server.intercept = (call) => {
    if (once && argsOf(call, "delete")) {
      once = false;
      server.edit("user_watchlists", "extra", { model_slugs: ["remote/a", "late"] });
    }
    return undefined;
  };
  await view.unstar("remote/a");
  expect(server.stars("a")).toEqual([["late"]]);
  expect(storage.saved("stars", "a")).toBeNull();
  view.unmount();
});

it("shows the saved list before it drops the waiting star", async () => {
  const view = await open("a");
  const shown: unknown[] = [];
  const remove = storage.removeItem.bind(storage);
  vi.spyOn(storage, "removeItem").mockImplementation((key) => {
    shown.push(view.queryClient.getQueryData(queryKeys.watchlists("a")));
    remove(key);
  });
  await view.star("new/car");
  expect(shown).toEqual([expect.objectContaining({ value: [expect.objectContaining({ modelSlugs: ["remote/a", "new/car"] })] })]);
  view.unmount();
});

it.each([true, false])("keeps every star and the waiting edit when the list comes back without its models (%s)", async (on) => {
  const view = await open("a");
  server.intercept = (call) => (isWrite(call) ? undefined : { data: [{ ...server.tables.user_watchlists[0], model_slugs: undefined }] });
  await (on ? view.star("new/car") : view.unstar("remote/a"));
  expect(server.stars("a")).toEqual([["remote/a"]]);
  expect(storage.saved("stars", "a")).toEqual(on ? { "new/car": true } : { "remote/a": false });
  view.unmount();
});
