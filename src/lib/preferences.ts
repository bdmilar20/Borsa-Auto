import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { queryKeys } from "@/lib/queryKeys";
import type { Json, TablesInsert } from "@/integrations/supabase/types";
import { useAuth } from "@/lib/useAuth";
import type { RangeKey } from "@/lib/marketMetrics";
import type { Interests } from "@/lib/relevance";
import type { StoredGrids } from "@/lib/dashboardGrid";


type DataSource = "supabase" | "local";

export type Density = "comfortable" | "compact";

export interface Preferences {
  interestsMakes: string[];
  interestsEras: string[];
  ownsCollectorCar: "yes" | "no" | "prefer_not_to_say" | null;
  ownedCars: string[];
  uses: string[];
  budget: string | null;
  onboardedAt: string | null;
  defaultRange: RangeKey;
  density: Density;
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


export function toInterests(p: Preferences): Interests {
  return { makes: p.interestsMakes, eras: p.interestsEras };
}

export function normalizePreferences(raw: Partial<Preferences> | null | undefined): Preferences {
  const r = raw ?? {};
  return {
    ...DEFAULT_PREFERENCES,
    ...r,
    layout: {
      order: Array.isArray(r.layout?.order) ? r.layout.order : [],
      hidden: Array.isArray(r.layout?.hidden) ? r.layout.hidden : [],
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

const toJson = (value: object): NonNullable<Json> => JSON.parse(JSON.stringify(value));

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

export function isMissingTable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: string; status?: number };
  return e.code === "42P01" || e.code === "PGRST205" || e.status === 404;
}

export function adoptablePreferences(
  remoteRow: Row | null,
  local: Partial<Preferences> | null,
): Preferences | null {
  if (remoteRow) return null;
  if (!local || typeof local !== "object" || Object.keys(local).length === 0) return null;
  return normalizePreferences(local);
}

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


const accountKey = (key: string, userId: string | undefined) => (userId ? `${key}.${userId}` : key);

function readLocal<T>(key: string, userId: string | undefined, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(accountKey(key, userId)) ?? window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function clearLocal(key: string, userId: string) {
  try {
    window.localStorage.removeItem(accountKey(key, userId));
    window.localStorage.removeItem(key);
  } catch {}
}

function writeLocal(key: string, userId: string | undefined, value: unknown) {
  try {
    window.localStorage.setItem(accountKey(key, userId), JSON.stringify(value));
    if (userId) window.localStorage.removeItem(key);
  } catch {}
}


let remoteMissing = false;

const canUseRemote = (userId: string | undefined): userId is string => Boolean(userId) && !remoteMissing;

interface Loaded<T> {
  value: T;
  source: DataSource;
}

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



const loadPreferences = (userId: string | undefined): Promise<Loaded<Preferences>> =>
  withFallback(
    userId,
    async (uid) => {
      const { data, error } = await supabase
        .from("user_preferences")
        .select("*")
        .eq("user_id", uid)
        .maybeSingle();
      if (error) throw error;
      const adopt = adoptablePreferences(data, readLocal<Partial<Preferences> | null>(LOCAL_KEYS.preferences, userId, null));
      if (adopt) {
        const { error: upsertError } = await supabase
          .from("user_preferences")
          .upsert(preferencesToRow(uid, adopt), { onConflict: "user_id" });
        if (upsertError) throw upsertError;
        clearLocal(LOCAL_KEYS.preferences, uid);
        return adopt;
      }
      return preferencesFromRow(data);
    },
    () => normalizePreferences(readLocal<Partial<Preferences>>(LOCAL_KEYS.preferences, userId, {})),
  );

export function usePreferences() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const query = useQuery({
    queryKey: queryKeys.preferences(userId),
    staleTime: STALE_MS,
    queryFn: () => loadPreferences(userId),
  });
  return {
    ...query,
    preferences: query.data?.value ?? DEFAULT_PREFERENCES,
    source: query.data?.source,
    unavailable: !query.data && query.failureCount > 0,
  };
}

const oneAccount = (key: readonly unknown[]) => ({ mutationKey: key, scope: { id: key.join("/") } });

const isLastSave = (qc: QueryClient, key: readonly unknown[]) => qc.isMutating({ mutationKey: key }) === 1;

export function useUpdatePreferences() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const qc = useQueryClient();
  const key = queryKeys.preferences(userId);
  return useMutation({
    ...oneAccount(key),
    mutationFn: async (patch: Partial<Preferences>) => {
      const current = qc.getQueryData<Loaded<Preferences>>(key) ?? (await loadPreferences(userId));
      const next = mergePreferences(current.value, patch);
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
          writeLocal(LOCAL_KEYS.preferences, userId, next);
          return next;
        },
      );
    },
    onMutate: async (patch) => {
      if (canUseRemote(userId) && !qc.getQueryData(key)) {
        throw new Error("Saved preferences have not loaded, so nothing was saved");
      }
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Loaded<Preferences>>(key);
      if (previous) {
        qc.setQueryData<Loaded<Preferences>>(key, { ...previous, value: mergePreferences(previous.value, patch) });
      }
      return { previous };
    },
    onError: (_e, _p, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
      void qc.invalidateQueries({ queryKey: key });
    },
    onSuccess: (loaded) => {
      if (isLastSave(qc, key)) qc.setQueryData(key, loaded);
    },
  });
}



export function useWatchlists() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const query = useQuery({
    queryKey: queryKeys.watchlists(userId),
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
          const adopt = adoptableItems(data, readLocal<Watchlist[] | null>(LOCAL_KEYS.watchlists, userId, null));
          if (adopt.length > 0) {
            const { data: inserted, error: insertError } = await supabase
              .from("user_watchlists")
              .insert(adopt.map((w) => ({ user_id: uid, name: w.name, model_slugs: w.modelSlugs, position: w.position })))
              .select("id, name, model_slugs, position");
            if (insertError) throw insertError;
            clearLocal(LOCAL_KEYS.watchlists, uid);
            return sortWatchlists((inserted ?? []).map(watchlistFromRow));
          }
          return sortWatchlists((data ?? []).map(watchlistFromRow));
        },
        () => sortWatchlists(readLocal<Watchlist[]>(LOCAL_KEYS.watchlists, userId, [])),
      ),
  });
  return {
    ...query,
    watchlists: query.data?.value ?? [],
    source: query.data?.source,
  };
}

export interface SaveWatchlistInput {
  id: string;
  name: string;
  modelSlugs: string[];
  position?: number;
}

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
    ...oneAccount(key),
    mutationFn: async (input: TInput) => {
      const next =
        qc.getQueryData<Loaded<TItem[]>>(key)?.value ?? opts.apply(readLocal<TItem[]>(opts.localKey, userId, []), input);
      return withFallback(
        userId,
        async (uid) => {
          await opts.persist(uid, input, next);
          return next;
        },
        () => {
          writeLocal(opts.localKey, userId, next);
          return next;
        },
      );
    },
    onMutate: async (input: TInput) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Loaded<TItem[]>>(key);
      if (previous) qc.setQueryData<Loaded<TItem[]>>(key, { ...previous, value: opts.apply(previous.value, input) });
      return { previous };
    },
    onError: (_e, _i, ctx) => {
      if (ctx?.previous && isLastSave(qc, key)) qc.setQueryData(key, ctx.previous);
    },
    onSettled: () => {
      if (isLastSave(qc, key)) return qc.invalidateQueries({ queryKey: key });
    },
  });
}

export function useSaveWatchlist() {
  return useListMutation<SaveWatchlistInput, Watchlist>({
    keyFor: queryKeys.watchlists,
    localKey: LOCAL_KEYS.watchlists,
    apply: (list, input) => {
      const existing = list.find((w) => w.id === input.id);
      const item: Watchlist = {
        id: input.id,
        name: input.name,
        modelSlugs: input.modelSlugs,
        position: input.position ?? existing?.position ?? list.length,
      };
      return sortWatchlists(upsertById(list, item));
    },
    persist: async (uid, input, next) => {
      const row = {
        id: input.id,
        user_id: uid,
        name: input.name,
        model_slugs: input.modelSlugs,
        position: input.position ?? next.find((w) => w.id === input.id)?.position ?? 0,
      };
      const { error } = await supabase.from("user_watchlists").upsert(row, { onConflict: "id" });
      if (error) throw error;
    },
  });
}

export function useDeleteWatchlist() {
  return useListMutation<string, Watchlist>({
    keyFor: queryKeys.watchlists,
    localKey: LOCAL_KEYS.watchlists,
    apply: (list, id) => list.filter((w) => w.id !== id),
    persist: async (uid, id) => {
      const { error } = await supabase.from("user_watchlists").delete().eq("id", id).eq("user_id", uid);
      if (error) throw error;
    },
  });
}




export function useGarage() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const query = useQuery({
    queryKey: queryKeys.garage(userId),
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
          const adopt = adoptableItems(data, readLocal<GarageCar[] | null>(LOCAL_KEYS.garage, userId, null));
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
            clearLocal(LOCAL_KEYS.garage, uid);
            return (inserted ?? []).map(garageFromRow);
          }
          return (data ?? []).map(garageFromRow);
        },
        () => readLocal<GarageCar[]>(LOCAL_KEYS.garage, userId, []),
      ),
  });
  return {
    ...query,
    garage: query.data?.value ?? [],
    source: query.data?.source,
  };
}

export type SaveGarageInput = Omit<GarageCar, "id"> & { id?: string };

export function useSaveGarageCar() {
  return useListMutation<SaveGarageInput, GarageCar>({
    keyFor: queryKeys.garage,
    localKey: LOCAL_KEYS.garage,
    apply: (list, input) => upsertById(list, { ...input, id: input.id ?? newId() }),
    persist: async (uid, input) => {
      const { error } = await supabase.from("user_garage").upsert(
        {
          ...(input.id ? { id: input.id } : {}),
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
    keyFor: queryKeys.garage,
    localKey: LOCAL_KEYS.garage,
    apply: (list, id) => list.filter((c) => c.id !== id),
    persist: async (uid, id) => {
      const { error } = await supabase.from("user_garage").delete().eq("id", id).eq("user_id", uid);
      if (error) throw error;
    },
  });
}
