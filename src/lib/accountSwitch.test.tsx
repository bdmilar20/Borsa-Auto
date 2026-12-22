import { act, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { queryKeys } from "@/lib/queryKeys";
import { argsOf, type Call, type Reply } from "@/test/supabaseFake";
import { renderHook, waitFor } from "@/test/renderHook";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/hooks/use-mfa-required", () => ({ useMfaRequired: () => false }));

const sessionFor = (id: string): Session => ({
  access_token: "test",
  refresh_token: "test",
  expires_in: 3600,
  expires_at: 4102444800,
  token_type: "bearer",
  user: { id, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" },
});

const car = (id: string) => ({ id, modelSlug: id, year: 1990, purchasePrice: 1, purchaseDate: null, notes: null });
const isWrite = (call: Call) => call.ops.some(([op]) => op === "upsert" || op === "insert");
const written = (calls: Call[]) => calls.flatMap((call) => argsOf(call, "upsert")?.slice(0, 1) ?? []);

let items: Map<string, string>;
beforeEach(() => {
  items = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

async function open(read: (call: Call) => Reply, first = "a") {
  vi.resetModules();
  const { supabaseFake: fake } = await import("@/test/supabaseFake");
  fake.reset();
  const waiting: ((reply: Reply) => void)[] = [];
  fake.respond((call) => (isWrite(call) ? new Promise<Reply>((resolve) => waiting.push(resolve)) : read(call)));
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
    reply: async (index: number, reply: Reply = {}) => {
      await waitFor(() => expect(waiting.length).toBeGreaterThan(index));
      await act(async () => waiting[index](reply));
    },
  };
}

const rows = (call: Call): Reply => {
  const owner = argsOf(call, "eq")?.[1];
  if (call.table === "user_preferences") return { data: { user_id: owner, budget: `${owner}-budget`, onboarded_at: "2026-01-01" } };
  return { data: [] };
};

it.each([{}, { error: { code: "500" } }])("keeps account A's late answer to a save out of account B (%o)", async (reply) => {
  const view = await open(rows);
  act(() => {
    view.result.current.savePrefs.mutate({ budget: "a-private" });
    view.result.current.saveCar.mutate(car("a-car"));
  });
  await waitFor(() => expect(view.waiting).toHaveLength(2));
  await view.switchTo("b");
  await view.reply(0, reply);
  await view.reply(1, reply);
  await waitFor(() => expect(view.queryClient.isMutating()).toBe(0));
  expect(view.result.current.prefs.preferences.budget).toBe("b-budget");
  expect(view.result.current.garage.garage).toEqual([]);
  view.unmount();
});

it("writes a save to the account that made it when the account changes before it is sent", async () => {
  const view = await open(rows);
  act(() => view.result.current.savePrefs.mutate({ budget: "a-private" }));
  await view.switchTo("b");
  await waitFor(() => expect(view.waiting).toHaveLength(1));
  expect(written(view.fake.calls)).toEqual([expect.objectContaining({ user_id: "a", budget: "a-private" })]);
  await view.reply(0);
  view.unmount();
});

it("sends one account's saves in order and keeps every change", async () => {
  const view = await open(rows);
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
  expect(written(view.fake.calls).slice(-1)).toEqual([expect.objectContaining({ budget: "first", density: "compact" })]);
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

  const later = await open(() => ({ data: null }), "b");
  expect(later.waiting).toEqual([]);
  expect(later.result.current.garage.garage).toEqual([]);
  later.unmount();
});

it("starts a page afresh when the account changes under it", async () => {
  vi.resetModules();
  const { supabaseFake: fake } = await import("@/test/supabaseFake");
  fake.reset();
  fake.respond(rows);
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
