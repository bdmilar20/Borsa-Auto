import { useMemo } from "react";
import { useQuery, useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { claimDevice, readDevice, updateDevice } from "@/lib/deviceStore";
import { queryKeys } from "@/lib/queryKeys";
import { reportError } from "@/lib/reportError";
import { currentVisit, waitForVisit, type Visit } from "@/lib/saveGate";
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

export type PreferencesEdit = Partial<Preferences> | ((current: Preferences) => Partial<Preferences>);

export function mergePreferences(base: Preferences, edit: PreferencesEdit): Preferences {
  return normalizePreferences({ ...base, ...(typeof edit === "function" ? edit(base) : edit) });
}

export const listChange = (before: string[], after: string[]) => {
  const added = after.filter((item) => !before.includes(item));
  const removed = before.filter((item) => !after.includes(item));
  return (current: string[]) => [...new Set([...current.filter((item) => !removed.includes(item)), ...added])];
};

type Row = Record<string, unknown>;

const toJson = (value: object | undefined): NonNullable<Json> | undefined =>
  value && JSON.parse(JSON.stringify(value));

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

export function preferencesToRow(userId: string, p: Partial<Preferences>): TablesInsert<"user_preferences"> {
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

export const sortWatchlists = (lists: Watchlist[]) =>
  [...lists].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));

export const upsertById = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

export const newId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;


let remoteMissing = false;

const canUseRemote = (userId: string | undefined): userId is string => Boolean(userId) && !remoteMissing;

interface Loaded<T> {
  value: T;
  source: DataSource;
}

async function withFallback<T>(
  userId: string | undefined,
  remote: (uid: string) => Promise<T>,
  local: () => T | Promise<T>,
): Promise<Loaded<T>> {
  if (canUseRemote(userId)) {
    try {
      return { value: await remote(userId), source: "supabase" };
    } catch (error) {
      if (!isMissingTable(error)) throw error;
      remoteMissing = true;
    }
  }
  return { value: await local(), source: "local" };
}

const answer = <T,>({ data, error }: { data: T; error: unknown }): T => {
  if (error) throw error;
  return data;
};

async function ownRows<T>(uid: string, reply: { data: T[] | null; error: unknown }): Promise<T[]> {
  const rows = answer(reply);
  if (!Array.isArray(rows)) throw new Error("Missing account rows");
  if (rows.length > 0) return rows;
  const { session } = (await supabase.auth.getSession()).data;
  if (session && session.user.id !== uid) throw new Error("The account changed during this request");
  return rows;
}

const STALE_MS = 5 * 60_000;

class ChangedElsewhere extends Error {}

const useAccountId = () => useAuth().session?.user.id;

function useSaved<TValue, TEdit>(
  key: readonly unknown[],
  load: () => Promise<Loaded<TValue>>,
  apply: (value: TValue, edit: TEdit) => TValue,
) {
  const query = useQuery({ queryKey: key, staleTime: STALE_MS, queryFn: load });
  const edits = useMutationState({
    filters: { mutationKey: key, exact: true },
    select: ({ state }) => ({ status: state.status, edit: state.variables as TEdit }),
  });
  const { data } = query;
  const pending = useMemo(() => edits.filter(({ status }) => status === "pending").map(({ edit }) => edit), [edits]);
  const value = useMemo(() => data && pending.reduce(apply, data.value), [data, pending, apply]);
  const saveStatus = pending.length ? "pending" : edits[edits.length - 1]?.status;
  return { ...query, value, source: data?.source, saveStatus };
}

type Confirmed<TValue> = Loaded<(truth: TValue) => TValue>;

const visits = new WeakMap<object, Visit>();

export function useEdit<TEdit, TValue>(
  truthKey: readonly unknown[],
  save: (edit: TEdit, check: () => Promise<void>) => Promise<Confirmed<TValue>>,
  { mutationKey = truthKey, onMutate }: { mutationKey?: readonly unknown[]; onMutate?: () => void } = {},
) {
  const qc = useQueryClient();
  const scope = { id: truthKey.join("/") };
  return useMutation({
    mutationKey,
    scope,
    onMutate: (_edit: TEdit, context) => {
      onMutate?.();
      const visit = currentVisit();
      visits.set(context, visit);
      return visit;
    },
    mutationFn: async (edit, context) => {
      const check = () => waitForVisit(visits.get(context) ?? currentVisit());
      await check();
      return save(edit, check);
    },
    retry: (failures, error) => error instanceof ChangedElsewhere && failures < 3,
    retryDelay: 50,
    onSuccess: async ({ value: update, source }, _edit, visit) => {
      if (visit.ended) return;
      await qc.cancelQueries({ queryKey: truthKey });
      qc.setQueryData<Loaded<TValue>>(truthKey, (truth) => truth && { value: update(truth.value), source });
    },
    onSettled: () => {
      const queued = qc.isMutating({ predicate: ({ options }) => options.scope?.id === scope.id });
      if (queued === 1) void qc.invalidateQueries({ queryKey: truthKey });
    },
  });
}

const asRecord = (value: unknown): object => (typeof value === "object" && value !== null ? value : {});

async function readPreferences(uid: string) {
  const { data, error } = await supabase.from("user_preferences").select("*").eq("user_id", uid).maybeSingle();
  return (await ownRows(uid, { data: data ? [data] : [], error }))[0] ?? null;
}

async function loadPreferences(userId: string | undefined): Promise<Loaded<Preferences>> {
  if (userId) await claimDevice("preferences", userId, (own, unowned) => ({ ...asRecord(unowned), ...asRecord(own) }));
  const device = asRecord(readDevice("preferences", userId ?? null));
  return withFallback(
    userId,
    async (uid) => {
      const row = await readPreferences(uid);
      const adopt = adoptablePreferences(row, device);
      if (!adopt) return preferencesFromRow(row);
      const [stored] =
        answer(
          await supabase
            .from("user_preferences")
            .upsert(preferencesToRow(uid, adopt), { onConflict: "user_id", ignoreDuplicates: true })
            .select("*"),
        ) ?? [];
      if (stored) await updateDevice("preferences", uid, () => null);
      const saved = stored ?? (await readPreferences(uid));
      if (!saved) throw new Error("The settings on this device have not reached the account");
      return preferencesFromRow(saved);
    },
    () => normalizePreferences(device),
  );
}

export function usePreferences() {
  const userId = useAccountId();
  const query = useSaved(queryKeys.preferences(userId), () => loadPreferences(userId), mergePreferences);
  return {
    ...query,
    preferences: query.value ?? DEFAULT_PREFERENCES,
    unavailable: !query.data && query.failureCount > 0,
  };
}

export function useUpdatePreferences() {
  const userId = useAccountId();
  const qc = useQueryClient();
  const key = queryKeys.preferences(userId);
  return useEdit<PreferencesEdit, Preferences>(
    key,
    (edit, check) =>
      withFallback(
        userId,
        async (uid) => {
          const patch = typeof edit === "function" ? edit(preferencesFromRow(await readPreferences(uid))) : edit;
          await check();
          const [stored] =
            answer(
              await supabase.from("user_preferences").upsert(preferencesToRow(uid, patch), { onConflict: "user_id" }).select("*"),
            ) ?? [];
          if (!stored) throw new Error("The settings were not saved");
          return () => preferencesFromRow(stored);
        },
        async () => {
          await check();
          const saved = await updateDevice("preferences", userId ?? null, (device) =>
            mergePreferences(normalizePreferences(asRecord(device)), edit),
          );
          return () => saved;
        },
      ),
    {
      onMutate: () => {
        if (canUseRemote(userId) && !qc.getQueryData(key)) {
          throw new Error("Saved preferences have not loaded, so nothing was saved");
        }
      },
    },
  );
}

const asItems = <T,>(value: unknown): T[] => (Array.isArray(value) ? value : []);

interface ItemStore<TItem, TEdit> {
  store: "watchlists" | "garage";
  read: (uid: string) => Promise<TItem[]>;
  insert: (uid: string, items: TItem[]) => Promise<unknown>;
  apply: (items: TItem[], edit: TEdit | string) => TItem[];
}

async function loadItems<TItem extends { id: string }, TEdit>(
  { store, read, insert }: ItemStore<TItem, TEdit>,
  userId: string | undefined,
): Promise<Loaded<TItem[]>> {
  if (userId) {
    await claimDevice(store, userId, (own, unowned) => asItems<TItem>(own).reduce(upsertById, asItems<TItem>(unowned)));
  }
  const device = asItems<TItem>(readDevice(store, userId ?? null));
  return withFallback(
    userId,
    async (uid) => {
      if (device.length === 0) return read(uid);
      await insert(uid, device);
      const items = await read(uid);
      const byId = new Map(items.map((item) => [item.id, item]));
      const differs = (item: TItem) => {
        const row = byId.get(item.id);
        return row && (Object.keys(row) as (keyof TItem)[]).some((key) => JSON.stringify(row[key]) !== JSON.stringify(item[key] ?? null));
      };
      const conflicts = device.filter(differs);
      try {
        if (conflicts.length > 0) {
          await updateDevice(`${store}.conflict`, uid, (saved) => conflicts.reduce(upsertById, asItems<TItem>(saved)));
        }
        await updateDevice(store, uid, (saved) => {
          const waiting = asItems<TItem>(saved).filter(({ id }) => !byId.has(id));
          return waiting.length > 0 ? waiting : null;
        });
      } catch (error) {
        reportError(`${store}.device`, error);
      }
      if (device.some(({ id }) => !byId.has(id))) throw new Error(`Part of the ${store} on this device has not reached the account`);
      return items;
    },
    () => device,
  );
}

const useItems = <TItem extends { id: string }, TEdit>(items: ItemStore<TItem, TEdit>) => {
  const userId = useAccountId();
  return useSaved(queryKeys[items.store](userId), () => loadItems(items, userId), items.apply);
};

function useItemEdit<TItem extends { id: string }, TEdit, TInput extends TEdit | string>(
  { store, apply }: ItemStore<TItem, TEdit>,
  save: (uid: string, edit: TInput, check: () => Promise<void>) => Promise<TItem | null>,
) {
  const userId = useAccountId();
  return useEdit<TInput, TItem[]>(queryKeys[store](userId), (edit, check) =>
    withFallback(
      userId,
      async (uid) => {
        const stored = await save(uid, edit, check);
        return (items: TItem[]) => (stored ? upsertById(items, stored) : apply(items, edit));
      },
      async () => {
        await check();
        const saved = await updateDevice(store, userId ?? null, (device) => apply(asItems(device), edit));
        return () => saved;
      },
    ),
  );
}

export type Stars = Record<string, boolean>;

export const applyStars = (slugs: string[], stars: Stars): string[] => [
  ...slugs.filter((slug) => stars[slug] !== false),
  ...Object.keys(stars).filter((slug) => stars[slug] && !slugs.includes(slug)),
];

export const isDefaultWatchlist = (list: Pick<Watchlist, "name" | "position">) =>
  list.name === DEFAULT_WATCHLIST_NAME && list.position === 0;

export const defaultSlugs = (lists: Watchlist[]): string[] => [
  ...new Set(lists.filter(isDefaultWatchlist).flatMap((list) => list.modelSlugs)),
];

export interface SaveWatchlistInput {
  id: string;
  name?: string;
  position?: number;
  stars?: Stars;
}

const editList = (list: Watchlist | undefined, { id, name, position, stars = {} }: SaveWatchlistInput): Watchlist => ({
  id,
  name: name ?? list?.name ?? "",
  modelSlugs: applyStars(list?.modelSlugs ?? [], stars),
  position: position ?? list?.position ?? 0,
});

const LIST_COLUMNS = "id, name, model_slugs, position, updated_at";
const UNIQUE_VIOLATION = "23505";

const readLists = async (uid: string) =>
  ownRows(
    uid,
    await supabase.from("user_watchlists").select(LIST_COLUMNS).eq("user_id", uid).order("position").order("created_at").order("id"),
  );

type ListRow = Awaited<ReturnType<typeof readLists>>[number];

const listToRow = (uid: string, { id, name, modelSlugs, position }: Watchlist) => ({
  id,
  user_id: uid,
  name,
  model_slugs: modelSlugs,
  position,
});

async function writeList(uid: string, seen: ListRow | undefined, next: Watchlist): Promise<Watchlist> {
  const table = supabase.from("user_watchlists");
  const { data, error } = await (seen
    ? table.update(listToRow(uid, next)).eq("id", seen.id).eq("user_id", uid).eq("updated_at", seen.updated_at)
    : table.insert(listToRow(uid, next))
  ).select(LIST_COLUMNS);
  if (error && error.code !== UNIQUE_VIOLATION) throw error;
  const stored = data?.[0];
  if (!stored) throw new ChangedElsewhere("The watchlist changed elsewhere before this save");
  return wholeList(stored);
}

function wholeList(row: ListRow): Watchlist {
  if (!Array.isArray(row.model_slugs) || typeof row.name !== "string" || typeof row.position !== "number") {
    throw new Error("The watchlist came back incomplete");
  }
  return watchlistFromRow(row);
}

const toLists = (rows: ListRow[]) => sortWatchlists(rows.map(watchlistFromRow));

async function deleteRow(table: "user_watchlists" | "user_garage", uid: string, id: string, version?: string) {
  const deletion = supabase.from(table).delete().eq("id", id).eq("user_id", uid);
  if (version !== undefined) deletion.eq("updated_at", version);
  const deleted = await ownRows(uid, await deletion.select("id"));
  if (deleted.length === 0) {
    const remaining = await ownRows(uid, await supabase.from(table).select("id").eq("id", id).eq("user_id", uid));
    if (remaining.length) throw new ChangedElsewhere("The row changed before deletion");
  }
  return null;
}

export async function saveStars(uid: string, pending: Stars | (() => Stars)): Promise<Watchlist[]> {
  const rows = await readLists(uid);
  const stars = typeof pending === "function" ? pending() : pending;
  const lists = toLists(rows);
  const [seen, ...extra] = rows.filter((row) => isDefaultWatchlist(watchlistFromRow(row)));
  extra.forEach(wholeList);
  const slugs = applyStars(defaultSlugs(lists), stars);
  const kept = seen && wholeList(seen);
  if (kept ? kept.modelSlugs.join() !== slugs.join() : slugs.length > 0) {
    const next = { id: kept?.id ?? uid, name: DEFAULT_WATCHLIST_NAME, modelSlugs: slugs, position: 0 };
    lists.splice(0, lists.length, ...upsertById(lists, await writeList(uid, seen, next)));
  }
  for (const { id, updated_at } of extra) {
    await deleteRow("user_watchlists", uid, id, updated_at);
  }
  return sortWatchlists(lists.filter(({ id }) => !extra.some((row) => row.id === id)));
}

const WATCHLISTS: ItemStore<Watchlist, SaveWatchlistInput> = {
  store: "watchlists",
  read: async (uid) => toLists(await readLists(uid)),
  insert: async (uid, lists) =>
    answer(
      await supabase
        .from("user_watchlists")
        .upsert(lists.map((list) => listToRow(uid, list)), { onConflict: "id", ignoreDuplicates: true }),
    ),
  apply: (lists, edit) =>
    typeof edit === "string"
      ? lists.filter(({ id }) => id !== edit)
      : sortWatchlists(upsertById(lists, editList(lists.find(({ id }) => id === edit.id), edit))),
};

export function useWatchlists() {
  const query = useItems(WATCHLISTS);
  return { ...query, watchlists: query.value ?? [] };
}

export const useSaveWatchlist = () =>
  useItemEdit(WATCHLISTS, async (uid, edit: SaveWatchlistInput, check) => {
    const seen = (await readLists(uid)).find(({ id }) => id === edit.id);
    await check();
    if (!seen && edit.position === undefined) throw new Error("That watchlist no longer exists");
    return writeList(uid, seen, editList(seen && wholeList(seen), edit));
  });

export const useDeleteWatchlist = () =>
  useItemEdit(WATCHLISTS, (uid, id: string) => deleteRow("user_watchlists", uid, id));

const GARAGE_COLUMNS = "id, model_slug, year, purchase_price, purchase_date, notes";

const garageToRow = (uid: string, car: GarageCar) => ({
  id: car.id,
  user_id: uid,
  model_slug: car.modelSlug,
  year: car.year,
  purchase_price: car.purchasePrice,
  purchase_date: car.purchaseDate,
  notes: car.notes,
});

const GARAGE: ItemStore<GarageCar, GarageCar> = {
  store: "garage",
  read: async (uid) =>
    (await ownRows(uid, await supabase.from("user_garage").select(GARAGE_COLUMNS).eq("user_id", uid).order("created_at"))).map(garageFromRow),
  insert: async (uid, cars) =>
    answer(
      await supabase
        .from("user_garage")
        .upsert(cars.map((car) => garageToRow(uid, car)), { onConflict: "id", ignoreDuplicates: true }),
    ),
  apply: (cars, edit) => (typeof edit === "string" ? cars.filter(({ id }) => id !== edit) : upsertById(cars, edit)),
};

export function useGarage() {
  const query = useItems(GARAGE);
  return { ...query, garage: query.value ?? [] };
}

export const useSaveGarageCar = () =>
  useItemEdit(GARAGE, async (uid, car: GarageCar) => {
    const [stored] =
      answer(await supabase.from("user_garage").upsert(garageToRow(uid, car), { onConflict: "id" }).select(GARAGE_COLUMNS)) ?? [];
    if (!stored) throw new Error("The car was not saved");
    return garageFromRow(stored);
  });

export const useDeleteGarageCar = () =>
  useItemEdit(GARAGE, (uid, id: string) => deleteRow("user_garage", uid, id));
