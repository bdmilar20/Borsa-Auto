import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json, TablesInsert } from "@/integrations/supabase/types";
import { useAuth } from "@/lib/useAuth";
import type { RangeKey } from "@/lib/marketMetrics";
import type { Interests } from "@/lib/relevance";
import type { StoredGrids } from "@/lib/dashboardGrid";

/**
 * Per-user preferences, watchlists and garage.
 *
 * Backed by `user_preferences`, `user_watchlists` and `user_garage`
 * (`supabase/migrations/20261209120000_user_preferences.sql`). While the user is
 * signed out, or the tables do not exist yet (migration unapplied), everything
 * reads and writes localStorage instead, so the UI works either way. Hooks expose
 * `source` so a screen can say where the data lives. All writes are optimistic.
 * The first remote read for a user with no rows copies any data saved locally
 * before the tables existed, then clears the local copy so it moves to exactly
 * one account.
 */

export type DataSource = "supabase" | "local";

export type Density = "comfortable" | "compact";

export interface Preferences {
  interestsMakes: string[];
  /** Decade buckets, e.g. `1980s`. */
  interestsEras: string[];
  ownsCollectorCar: "yes" | "no" | "prefer_not_to_say" | null;
  ownedCars: string[];
  uses: string[];
  budget: string | null;
  onboardedAt: string | null;
  defaultRange: RangeKey;
  density: Density;
  /**
   * Dashboard panels: which are hidden, and where each sits on the grid per
   * breakpoint (`grid`, absent until the user arranges them). `order` is from
   * the list-only layout before the grid and is no longer read.
   */
  layout: { order: string[]; hidden: string[]; grid?: StoredGrids };
  pinnedIndexes: string[];
}

export const DEFAULT_PREFERENCES: Preferences = {
  interestsMakes: [],
  interestsEras: [],
  ownsCollectorCar: null,
  ownedCars: [],
  uses: [],
  budget: null,
  onboardedAt: null,
  defaultRange: "1Y",
  density: "comfortable",
  layout: { order: [], hidden: [] },
  pinnedIndexes: [],
};

export interface Watchlist {
  id: string;
  name: string;
  modelSlugs: string[];
  position: number;
}

export interface GarageCar {
  id: string;
  modelSlug: string;
  year: number | null;
  purchasePrice: number | null;
  purchaseDate: string | null;
  notes: string | null;
}

export const DEFAULT_WATCHLIST_NAME = "Watchlist";

export const LOCAL_KEYS = {
  preferences: "borsa.prefs.v1",
  watchlists: "borsa.watchlists.v1",
  garage: "borsa.garage.v1",
} as const;

// ---------------------------------------------------------------------------
// Pure helpers (tested)
// ---------------------------------------------------------------------------

export function toInterests(p: Preferences): Interests {
  return { makes: p.interestsMakes, eras: p.interestsEras };
}

/** Layer a stored (possibly partial, possibly older-shaped) value over the defaults. */
export function normalizePreferences(raw: Partial<Preferences> | null | undefined): Preferences {
  const r = raw ?? {};
  return {
    ...DEFAULT_PREFERENCES,
    ...r,
    layout: {
      order: Array.isArray(r.layout?.order) ? r.layout.order : [],
      hidden: Array.isArray(r.layout?.hidden) ? r.layout.hidden : [],
      // Kept as stored; `sanitizeGrid` validates each layout when it is read.
      ...(r.layout?.grid && typeof r.layout.grid === "object" && !Array.isArray(r.layout.grid)
        ? { grid: r.layout.grid }
        : {}),
    },
  };
}

export function mergePreferences(base: Preferences, patch: Partial<Preferences>): Preferences {
  return normalizePreferences({ ...base, ...patch });
}

type Row = Record<string, unknown>;

/**
 * The layout is plain data, but its interfaces lack the index signature `Json`
 * requires. Round-tripping proves it is JSON instead of asserting it; the body
 * sent is the same one supabase-js would serialise.
 */
const toJson = (value: unknown): Json => JSON.parse(JSON.stringify(value ?? null));

export function preferencesFromRow(row: Row | null): Preferences {
  if (!row) return DEFAULT_PREFERENCES;
  const arr = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
  return normalizePreferences({
    interestsMakes: arr(row.interests_makes),
    interestsEras: arr(row.interests_eras),
    ownsCollectorCar: (row.owns_collector_car as Preferences["ownsCollectorCar"]) ?? null,
    ownedCars: arr(row.owned_cars),
    uses: arr(row.uses),
    budget: (row.budget as string | null) ?? null,
    onboardedAt: (row.onboarded_at as string | null) ?? null,
    defaultRange: ((row.default_range as RangeKey) ?? "1Y"),
    density: ((row.density as Density) ?? "comfortable"),
    layout: (row.layout as Preferences["layout"]) ?? undefined,
    pinnedIndexes: arr(row.pinned_indexes),
  });
}

export function preferencesToRow(userId: string, p: Preferences): TablesInsert<"user_preferences"> {
  return {
    user_id: userId,
    interests_makes: p.interestsMakes,
    interests_eras: p.interestsEras,
    owns_collector_car: p.ownsCollectorCar,
    owned_cars: p.ownedCars,
    uses: p.uses,
    budget: p.budget,
    onboarded_at: p.onboardedAt,
    default_range: p.defaultRange,
    density: p.density,
    layout: toJson(p.layout),
    pinned_indexes: p.pinnedIndexes,
  };
}

export const watchlistFromRow = (r: Row): Watchlist => ({
  id: String(r.id),
  name: String(r.name),
  modelSlugs: Array.isArray(r.model_slugs) ? (r.model_slugs as string[]) : [],
  position: Number(r.position ?? 0),
});

export const garageFromRow = (r: Row): GarageCar => ({
  id: String(r.id),
  modelSlug: String(r.model_slug),
  year: r.year == null ? null : Number(r.year),
  purchasePrice: r.purchase_price == null ? null : Number(r.purchase_price),
  purchaseDate: (r.purchase_date as string | null) ?? null,
  notes: (r.notes as string | null) ?? null,
});

/**
 * True when the error means the table is not there (migration unapplied):
 * Postgres `42P01`, PostgREST `PGRST205`, or a bare HTTP 404.
 */
export function isMissingTable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: string; status?: number };
  return e.code === "42P01" || e.code === "PGRST205" || e.status === 404;
}

/**
 * Preferences saved to localStorage before the tables existed, to copy into a
 * user's first remote row. Returns null when the user already has a row or
 * nothing was saved locally, so a returning user is never overwritten and a
 * user who onboarded in local mode is not sent through the questionnaire again.
 */
export function adoptablePreferences(
  remoteRow: Row | null,
  local: Partial<Preferences> | null,
): Preferences | null {
  if (remoteRow) return null;
  if (!local || typeof local !== "object" || Object.keys(local).length === 0) return null;
  return normalizePreferences(local);
}

/** Local items to copy up: only when the user has nothing remote yet. */
export const adoptableItems = <T>(remote: unknown[] | null, local: T[] | null): T[] =>
  (remote?.length ?? 0) === 0 && Array.isArray(local) ? local : [];

export const sortWatchlists = (lists: Watchlist[]) =>
  [...lists].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));

export const upsertById = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

export const newId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

// ---------------------------------------------------------------------------
// Local storage
// ---------------------------------------------------------------------------

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function clearLocal(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage unavailable; nothing to clear.
  }
}

function writeLocal(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable; the optimistic cache still serves this session.
  }
}

// ---------------------------------------------------------------------------
// Backend selection
// ---------------------------------------------------------------------------

/** Set once any call proves the tables are missing, so we stop sending doomed requests. */
let remoteMissing = false;

const canUseRemote = (userId: string | undefined): userId is string => Boolean(userId) && !remoteMissing;

interface Loaded<T> {
  value: T;
  source: DataSource;
}

/** Run `remote`; if the table is missing, remember that and run `local` instead. */
async function withFallback<T>(
  userId: string | undefined,
  remote: (uid: string) => Promise<T>,
  local: () => T,
): Promise<Loaded<T>> {
  if (canUseRemote(userId)) {
    try {
      return { value: await remote(userId), source: "supabase" };
    } catch (error) {
      if (!isMissingTable(error)) throw error;
      remoteMissing = true;
    }
  }
  return { value: local(), source: "local" };
}

const STALE_MS = 5 * 60_000;

// ---------------------------------------------------------------------------
// Preferences
// ---------------------------------------------------------------------------

const prefsKey = (userId: string | undefined) => ["preferences", userId ?? "anon"] as const;

export function usePreferences() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const query = useQuery({
    queryKey: prefsKey(userId),
    staleTime: STALE_MS,
    queryFn: (): Promise<Loaded<Preferences>> =>
      withFallback(
        userId,
        async (uid) => {
          const { data, error } = await supabase
            .from("user_preferences")
            .select("*")
            .eq("user_id", uid)
            .maybeSingle();
          if (error) throw error;
          const adopt = adoptablePreferences(data, readLocal<Partial<Preferences> | null>(LOCAL_KEYS.preferences, null));
          if (adopt) {
            const { error: upsertError } = await supabase
              .from("user_preferences")
              .upsert(preferencesToRow(uid, adopt), { onConflict: "user_id" });
            if (upsertError) throw upsertError;
            clearLocal(LOCAL_KEYS.preferences);
            return adopt;
          }
          return preferencesFromRow(data);
        },
        () => normalizePreferences(readLocal<Partial<Preferences>>(LOCAL_KEYS.preferences, {})),
      ),
  });
  return {
    ...query,
    preferences: query.data?.value ?? DEFAULT_PREFERENCES,
    source: (query.data?.source ?? "local") as DataSource,
  };
}

export function useUpdatePreferences() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const qc = useQueryClient();
  const key = prefsKey(userId);
  return useMutation({
    mutationFn: async (patch: Partial<Preferences>) => {
      const current = qc.getQueryData<Loaded<Preferences>>(key)?.value ?? DEFAULT_PREFERENCES;
      const next = mergePreferences(current, patch);
      return withFallback(
        userId,
        async (uid) => {
          const { error } = await supabase
            .from("user_preferences")
            .upsert(preferencesToRow(uid, next), { onConflict: "user_id" });
          if (error) throw error;
          return next;
        },
        () => {
          writeLocal(LOCAL_KEYS.preferences, next);
          return next;
        },
      );
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Loaded<Preferences>>(key);
      const base = previous?.value ?? DEFAULT_PREFERENCES;
      qc.setQueryData<Loaded<Preferences>>(key, {
        value: mergePreferences(base, patch),
        source: previous?.source ?? "local",
      });
      return { previous };
    },
    onError: (_e, _p, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
    },
    onSuccess: (loaded) => qc.setQueryData(key, loaded),
  });
}

// ---------------------------------------------------------------------------
// Watchlists
// ---------------------------------------------------------------------------

const listsKey = (userId: string | undefined) => ["watchlists", userId ?? "anon"] as const;

export function useWatchlists() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const query = useQuery({
    queryKey: listsKey(userId),
    staleTime: STALE_MS,
    queryFn: (): Promise<Loaded<Watchlist[]>> =>
      withFallback(
        userId,
        async (uid) => {
          const { data, error } = await supabase
            .from("user_watchlists")
            .select("id, name, model_slugs, position")
            .eq("user_id", uid)
            .order("position");
          if (error) throw error;
          const adopt = adoptableItems(data, readLocal<Watchlist[] | null>(LOCAL_KEYS.watchlists, null));
          if (adopt.length > 0) {
            const { data: inserted, error: insertError } = await supabase
              .from("user_watchlists")
              .insert(adopt.map((w) => ({ user_id: uid, name: w.name, model_slugs: w.modelSlugs, position: w.position })))
              .select("id, name, model_slugs, position");
            if (insertError) throw insertError;
            clearLocal(LOCAL_KEYS.watchlists);
            return sortWatchlists((inserted ?? []).map(watchlistFromRow));
          }
          return sortWatchlists((data ?? []).map(watchlistFromRow));
        },
        () => sortWatchlists(readLocal<Watchlist[]>(LOCAL_KEYS.watchlists, [])),
      ),
  });
  return {
    ...query,
    watchlists: query.data?.value ?? [],
    source: (query.data?.source ?? "local") as DataSource,
  };
}

export interface SaveWatchlistInput {
  id?: string;
  name: string;
  modelSlugs: string[];
  position?: number;
}

/** Shared optimistic scaffolding for list-shaped resources. */
function useListMutation<TInput, TItem extends { id: string }>(opts: {
  keyFor: (userId: string | undefined) => readonly unknown[];
  apply: (list: TItem[], input: TInput) => TItem[];
  persist: (userId: string, input: TInput, next: TItem[]) => Promise<void>;
  localKey: string;
}) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const qc = useQueryClient();
  const key = opts.keyFor(userId);
  return useMutation({
    mutationFn: async (input: TInput) => {
      const next = qc.getQueryData<Loaded<TItem[]>>(key)?.value ?? [];
      return withFallback(
        userId,
        async (uid) => {
          await opts.persist(uid, input, next);
          return next;
        },
        () => {
          writeLocal(opts.localKey, next);
          return next;
        },
      );
    },
    onMutate: async (input: TInput) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Loaded<TItem[]>>(key);
      qc.setQueryData<Loaded<TItem[]>>(key, {
        value: opts.apply(previous?.value ?? [], input),
        source: previous?.source ?? "local",
      });
      return { previous };
    },
    onError: (_e, _i, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}

export function useSaveWatchlist() {
  return useListMutation<SaveWatchlistInput, Watchlist>({
    keyFor: listsKeyFor,
    localKey: LOCAL_KEYS.watchlists,
    apply: (list, input) => {
      const existing = input.id ? list.find((w) => w.id === input.id) : undefined;
      const item: Watchlist = {
        id: input.id ?? newId(),
        name: input.name,
        modelSlugs: input.modelSlugs,
        position: input.position ?? existing?.position ?? list.length,
      };
      return sortWatchlists(upsertById(list, item));
    },
    persist: async (uid, input, next) => {
      // `next` was computed by `apply` in onMutate, so the saved row is the cached one.
      const saved = input.id
        ? next.find((w) => w.id === input.id)
        : next.find((w) => w.name === input.name && w.modelSlugs === input.modelSlugs) ?? next[next.length - 1];
      const row = {
        ...(saved ? { id: saved.id } : {}),
        user_id: uid,
        name: input.name,
        model_slugs: input.modelSlugs,
        position: saved?.position ?? input.position ?? 0,
      };
      const { error } = await supabase.from("user_watchlists").upsert(row, { onConflict: "id" });
      if (error) throw error;
    },
  });
}

export function useDeleteWatchlist() {
  return useListMutation<string, Watchlist>({
    keyFor: listsKeyFor,
    localKey: LOCAL_KEYS.watchlists,
    apply: (list, id) => list.filter((w) => w.id !== id),
    persist: async (uid, id) => {
      const { error } = await supabase.from("user_watchlists").delete().eq("id", id).eq("user_id", uid);
      if (error) throw error;
    },
  });
}

function listsKeyFor(userId: string | undefined) {
  return listsKey(userId);
}

// ---------------------------------------------------------------------------
// Garage
// ---------------------------------------------------------------------------

const garageKey = (userId: string | undefined) => ["garage", userId ?? "anon"] as const;
const garageKeyFor = (userId: string | undefined) => garageKey(userId);

export function useGarage() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const query = useQuery({
    queryKey: garageKey(userId),
    staleTime: STALE_MS,
    queryFn: (): Promise<Loaded<GarageCar[]>> =>
      withFallback(
        userId,
        async (uid) => {
          const { data, error } = await supabase
            .from("user_garage")
            .select("id, model_slug, year, purchase_price, purchase_date, notes")
            .eq("user_id", uid)
            .order("created_at");
          if (error) throw error;
          const adopt = adoptableItems(data, readLocal<GarageCar[] | null>(LOCAL_KEYS.garage, null));
          if (adopt.length > 0) {
            const { data: inserted, error: insertError } = await supabase
              .from("user_garage")
              .insert(
                adopt.map((c) => ({
                  user_id: uid,
                  model_slug: c.modelSlug,
                  year: c.year,
                  purchase_price: c.purchasePrice,
                  purchase_date: c.purchaseDate,
                  notes: c.notes,
                })),
              )
              .select("id, model_slug, year, purchase_price, purchase_date, notes");
            if (insertError) throw insertError;
            clearLocal(LOCAL_KEYS.garage);
            return (inserted ?? []).map(garageFromRow);
          }
          return (data ?? []).map(garageFromRow);
        },
        () => readLocal<GarageCar[]>(LOCAL_KEYS.garage, []),
      ),
  });
  return {
    ...query,
    garage: query.data?.value ?? [],
    source: (query.data?.source ?? "local") as DataSource,
  };
}

export type SaveGarageInput = Omit<GarageCar, "id"> & { id?: string };

export function useSaveGarageCar() {
  return useListMutation<SaveGarageInput, GarageCar>({
    keyFor: garageKeyFor,
    localKey: LOCAL_KEYS.garage,
    apply: (list, input) => upsertById(list, { ...input, id: input.id ?? newId() }),
    persist: async (uid, input, next) => {
      const saved = input.id ? next.find((c) => c.id === input.id) : next[next.length - 1];
      const { error } = await supabase.from("user_garage").upsert(
        {
          ...(saved ? { id: saved.id } : {}),
          user_id: uid,
          model_slug: input.modelSlug,
          year: input.year,
          purchase_price: input.purchasePrice,
          purchase_date: input.purchaseDate,
          notes: input.notes,
        },
        { onConflict: "id" },
      );
      if (error) throw error;
    },
  });
}

export function useDeleteGarageCar() {
  return useListMutation<string, GarageCar>({
    keyFor: garageKeyFor,
    localKey: LOCAL_KEYS.garage,
    apply: (list, id) => list.filter((c) => c.id !== id),
    persist: async (uid, id) => {
      const { error } = await supabase.from("user_garage").delete().eq("id", id).eq("user_id", uid);
      if (error) throw error;
    },
  });
}
