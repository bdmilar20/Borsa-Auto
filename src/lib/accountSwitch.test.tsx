import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { queryKeys } from "@/lib/queryKeys";
import { accountServer, isWrite, sessionFor, stubDevice } from "@/test/accounts";
import { argsOf, type Call, type Reply } from "@/test/supabaseFake";
import { renderHook, waitFor } from "@/test/renderHook";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/hooks/use-mfa-required", () => ({ useMfaRequired: () => false }));

const car = (id: string) => ({ id, modelSlug: id, year: 1990, purchasePrice: 1, purchaseDate: null, notes: null });
const written = (calls: Call[]) => calls.flatMap((call) => argsOf(call, "upsert")?.slice(0, 1) ?? []);

let server: ReturnType<typeof accountServer>;
beforeEach(() => {
  stubDevice();
  server = accountServer({
    user_preferences: ["a", "b"].map((id) => ({ user_id: id, budget: `${id}-budget`, onboarded_at: "2026-01-01" })),
  });
});
afterEach(() => vi.unstubAllGlobals());

async function open(read: (call: Call) => Reply | Promise<Reply> = server.handle, first = "a") {
  vi.resetModules();
  const { supabaseFake: fake } = await import("@/test/supabaseFake");
  fake.reset();
  const waiting: ((reply: Reply | undefined) => void)[] = [];
  fake.respond((call) => (isWrite(call) ? new Promise<Reply>((resolve) => waiting.push((reply) => resolve(reply ?? server.handle(call)))) : read(call)));
  const prefs = await import("@/lib/preferences");
  const { AuthContext } = await import("@/lib/useAuth");
  let signIn: (id: string) => void = () => {};
  function Account({ children }: { children: ReactNode }) {
    const [id, setId] = useState(first);
    signIn = setId;
    return <AuthContext.Provider value={{ session: sessionFor(id), loading: false }}>{children}</AuthContext.Provider>;
  }
  const view = renderHook(
    () => ({
      prefs: prefs.usePreferences(),
      garage: prefs.useGarage(),
      savePrefs: prefs.useUpdatePreferences(),
      saveCar: prefs.useSaveGarageCar(),
    }),
    (children) => <Account>{children}</Account>,
  );
  const loaded = () =>
    waitFor(() => {
      expect(view.queryClient.isFetching()).toBe(0);
      expect(view.result.current.prefs.isSuccess && view.result.current.garage.isSuccess).toBe(true);
    });
  await loaded();
  return {
    ...view,
    fake,
    waiting,
    switchTo: async (id: string) => {
      act(() => signIn(id));
      await loaded();
    },
    reply: async (index: number, reply?: Reply) => {
      await waitFor(() => expect(waiting.length).toBeGreaterThan(index));
      await act(async () => waiting[index](reply));
    },
  };
}

it.each([undefined, { error: { code: "500" } }])("keeps account A's late answer to a save out of account B (%o)", async (reply) => {
  const view = await open();
  act(() => {
    view.result.current.savePrefs.mutate({ budget: "a-private" });
    view.result.current.saveCar.mutate(car("a-car"));
  });
  await waitFor(() => expect(view.waiting).toHaveLength(2));
  await view.switchTo("b");
  await view.reply(0, reply);
  await view.reply(1, reply);
  await waitFor(() => expect(view.queryClient.isMutating()).toBe(0));
  const cached = (key: readonly unknown[]) => view.queryClient.getQueryData(key);
  expect(cached(queryKeys.preferences("b"))).toMatchObject({ value: { budget: "b-budget" } });
  expect(cached(queryKeys.garage("b"))).toMatchObject({ value: [] });
  expect(view.result.current.prefs.preferences.budget).toBe("b-budget");
  expect(view.result.current.garage.garage).toEqual([]);
  view.unmount();
});

it("writes a save to the account that made it when the account changes before it is sent", async () => {
  const view = await open();
  act(() => view.result.current.savePrefs.mutate({ budget: "a-private" }));
  await view.switchTo("b");
  await waitFor(() => expect(view.waiting).toHaveLength(1));
  expect(written(view.fake.calls)).toEqual([expect.objectContaining({ user_id: "a", budget: "a-private" })]);
  await view.reply(0);
  view.unmount();
});

it("sends one account's saves in order and keeps every change", async () => {
  const view = await open();
  act(() => {
    view.result.current.savePrefs.mutate({ budget: "first" });
    view.result.current.savePrefs.mutate({ density: "compact" });
  });
  await waitFor(() => expect(view.result.current.prefs.preferences.density).toBe("compact"));
  expect(view.waiting).toHaveLength(1);
  await view.reply(0);
  expect(view.result.current.prefs.preferences).toMatchObject({ budget: "first", density: "compact" });
  await view.reply(1);
  await waitFor(() => expect(view.queryClient.isMutating()).toBe(0));
  expect(server.tables.user_preferences[0]).toMatchObject({ user_id: "a", budget: "first", density: "compact" });
  expect(view.result.current.prefs.preferences).toMatchObject({ budget: "first", density: "compact" });
  view.unmount();
});

it.each(["before", "after"])("keeps a later settings save queued %s a failure when its refresh is slow", async (when) => {
  let slow: Promise<unknown> | undefined;
  const view = await open();
  view.fake.respond((call) => {
    if (isWrite(call)) return new Promise<Reply>((resolve) => view.waiting.push((reply) => resolve(reply ?? server.handle(call))));
    const seen = server.handle(call);
    return slow ? slow.then(() => seen) : seen;
  });
  let release = () => {};
  slow = new Promise<void>((resolve) => { release = resolve; });
  const saveDensity = () => act(() => view.result.current.savePrefs.mutate({ density: "compact" }));
  act(() => view.result.current.savePrefs.mutate({ budget: "lost" }));
  if (when === "before") saveDensity();
  await view.reply(0, { error: { code: "500" } });
  if (when === "after") {
    await waitFor(() => expect(view.result.current.prefs.isFetching).toBe(true));
    saveDensity();
  }
  await view.reply(1);
  if (when === "before") await waitFor(() => expect(view.result.current.prefs.isFetching).toBe(true));
  await waitFor(() => expect(view.queryClient.isMutating()).toBe(0));
  slow = undefined;
  await act(async () => release());
  await waitFor(() => expect(view.queryClient.isFetching()).toBe(0));
  expect(view.result.current.prefs.preferences).toMatchObject({ budget: "a-budget", density: "compact" });
  expect(view.queryClient.getQueryData(queryKeys.preferences("a"))).toMatchObject({ value: { budget: "a-budget", density: "compact" } });
  view.unmount();
});

it("keeps a confirmed setting when an older read returns with a second save pending", async () => {
  const view = await open(server.respond);
  let release = () => {};
  server.intercept = (call) => {
    const seen = server.handle(call);
    return new Promise<Reply>((resolve) => {
      release = () => resolve(seen);
    });
  };
  const read = view.result.current.prefs.refetch();
  await waitFor(() => expect(view.fake.callsTo("user_preferences")).toHaveLength(2));
  server.intercept = () => undefined;
  act(() => {
    view.result.current.savePrefs.mutate({ budget: "saved" });
    view.result.current.savePrefs.mutate({ density: "compact" });
  });
  await view.reply(0);
  await waitFor(() => expect(view.waiting).toHaveLength(2));
  await act(async () => {
    release();
    await read;
  });
  expect(view.queryClient.isMutating()).toBe(1);
  expect(view.queryClient.getQueryData(queryKeys.preferences("a"))).toMatchObject({ value: { budget: "saved" } });
  await view.reply(1);
  view.unmount();
});

it("removes only the car whose save failed, even when the refresh fails too", async () => {
  const view = await open();
  act(() => {
    view.result.current.saveCar.mutate(car("lost"));
    view.result.current.saveCar.mutate(car("kept"));
  });
  await waitFor(() => expect(view.result.current.garage.garage.map(({ id }) => id)).toEqual(["lost", "kept"]));
  expect(view.queryClient.getQueryData(queryKeys.garage("a"))).toMatchObject({ value: [] });
  await view.reply(0, { error: { code: "500" } });
  await waitFor(() => expect(view.result.current.garage.garage.map(({ id }) => id)).toEqual(["kept"]));
  view.fake.respond((call) => (isWrite(call) ? server.handle(call) : { error: { code: "500" } }));
  await view.reply(1);
  await waitFor(() => expect(view.result.current.garage.isError).toBe(true));
  expect(view.result.current.garage.garage).toEqual([car("kept")]);
  view.unmount();
});

it("does not refresh while another save is waiting", async () => {
  const view = await open();
  const reads = () => view.fake.calls.filter((call) => call.table === "user_garage" && !isWrite(call)).length;
  const before = reads();
  act(() => {
    view.result.current.saveCar.mutate(car("one"));
    view.result.current.saveCar.mutate(car("two"));
  });
  await view.reply(0, { error: { code: "500" } });
  await waitFor(() => expect(view.waiting).toHaveLength(2));
  expect(reads()).toBe(before);
  await view.reply(1);
  await waitFor(() => expect(reads()).toBe(before + 1));
  view.unmount();
});

it.each(["savePrefs", "saveCar"] as const)("fails %s when the server stores nothing", async (name) => {
  const view = await open();
  act(() => (name === "savePrefs" ? view.result.current.savePrefs.mutate({ budget: "lost" }) : view.result.current.saveCar.mutate(car("lost"))));
  await view.reply(0, { data: [] });
  await waitFor(() => expect(view.result.current[name].isError).toBe(true));
  expect(view.result.current.prefs.preferences.budget).toBe("a-budget");
  expect(view.result.current.garage.garage).toEqual([]);
  view.unmount();
});

it("keeps one account's device-only garage and settings from the next account", async () => {
  const view = await open(() => ({ error: { code: "PGRST205" } }));
  await act(() => view.result.current.saveCar.mutateAsync(car("a-car")));
  await act(() => view.result.current.savePrefs.mutateAsync({ budget: "a-private" }));
  await view.switchTo("b");
  expect(view.result.current.garage.garage).toEqual([]);
  expect(view.result.current.prefs.preferences.budget).toBeNull();
  await view.switchTo("a");
  expect(view.result.current.garage.garage).toEqual([car("a-car")]);
  view.unmount();

  const later = await open((call) => ({ data: call.table === "user_preferences" ? null : [] }), "b");
  expect(later.result.current.prefs.preferences.budget).toBeNull();
  expect(later.waiting).toEqual([]);
  expect(later.result.current.garage.garage).toEqual([]);
  later.unmount();
});

it("starts a page afresh when the account changes under it", async () => {
  vi.resetModules();
  const { supabaseFake: fake } = await import("@/test/supabaseFake");
  fake.reset();
  fake.respond(server.handle);
  const { AuthContext } = await import("@/lib/useAuth");
  const { default: RequireAuth } = await import("@/components/auth/RequireAuth");
  const { DEFAULT_PREFERENCES, usePreferences } = await import("@/lib/preferences");
  let signIn: (id: string) => void = () => {};
  let draft = "";
  function Page() {
    const { preferences } = usePreferences();
    const [answer] = useState(preferences.budget);
    draft = String(answer);
    return null;
  }
  const view = renderHook(
    () => null,
    (children) => {
      function Account() {
        const [id, setId] = useState("a");
        signIn = setId;
        return (
          <AuthContext.Provider value={{ session: sessionFor(id), loading: false }}>
            <MemoryRouter>
              <Routes>
                <Route element={<RequireAuth />}>
                  <Route path="/" element={<Page />} />
                </Route>
              </Routes>
            </MemoryRouter>
            {children}
          </AuthContext.Provider>
        );
      }
      return <Account />;
    },
  );
  await waitFor(() => expect(draft).toBe("a-budget"));
  view.queryClient.setQueryData(queryKeys.preferences("b"), {
    value: { ...DEFAULT_PREFERENCES, budget: "b-budget", onboardedAt: "2026-01-01" },
    source: "supabase",
  });
  act(() => signIn("b"));
  await waitFor(() => expect(draft).toBe("b-budget"));
  view.unmount();
});
