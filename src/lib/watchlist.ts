import { useSyncExternalStore } from "react";
import { useDefaultWatchlistSync } from "@/hooks/use-default-watchlist-sync";
import { useAuth } from "@/lib/useAuth";
import {
  DEFAULT_WATCHLIST_NAME,
  type Watchlist,
} from "@/lib/preferences";


type Owner = string | null;

const LEGACY_KEY = "borsa.watchlist.v1";
const LEGACY_OWNER_KEY = "borsa.watchlist.owner.v1";
const slotKey = (owner: Owner) => `borsa.watchlist.v2.${owner ?? "device"}`;

function unownedLegacyKeys(): string[] {
  try {
    const { localStorage } = window;
    return localStorage.getItem(LEGACY_KEY) && !localStorage.getItem(LEGACY_OWNER_KEY) ? [LEGACY_KEY] : [];
  } catch {
    return [];
  }
}

function readIds(key: string): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

const load = (owner: Owner): string[] =>
  [slotKey(owner), ...(owner === null ? unownedLegacyKeys() : [])].map(readIds).reduce(mergeIds, []);

function store(owner: Owner, ids: string[], keys: string[]): boolean {
  try {
    const removed = keys.map((key) => [key, window.localStorage.getItem(key)] as const);
    keys.forEach((key) => window.localStorage.removeItem(key));
    try {
      window.localStorage.setItem(slotKey(owner), JSON.stringify(ids));
      return true;
    } catch {
      for (const [key, value] of removed) if (value !== null) window.localStorage.setItem(key, value);
      return false;
    }
  } catch {
    return false;
  }
}

const memory = new Map<Owner, string[]>();
let current: Owner = null;
let deviceOnDisk: string[] = [];
const listeners = new Set<() => void>();

const notifyAll = () => listeners.forEach((notify) => notify());

function idsFor(owner: Owner): string[] {
  const known = memory.get(owner);
  if (known) return known;
  const loaded = load(owner);
  if (owner === null) deviceOnDisk = loaded;
  memory.set(owner, loaded);
  return loaded;
}

function rereadDevice() {
  const known = idsFor(null);
  const stored = load(null);
  const kept = known.filter((id) => stored.includes(id) || !deviceOnDisk.includes(id));
  memory.set(null, mergeIds(kept, stored.filter((id) => !deviceOnDisk.includes(id))));
  deviceOnDisk = stored;
}

function commit(next: string[]) {
  memory.set(current, next);
  const saved = store(current, next, current === null ? unownedLegacyKeys() : []);
  if (saved && current === null) deviceOnDisk = next;
  notifyAll();
}

export function setWatchlistOwner(owner: Owner) {
  if (owner === current) return;
  current = owner;
  if (owner !== null) {
    const device = load(null);
    const merged = mergeIds(idsFor(owner), device);
    if (device.length > 0 && store(owner, merged, [slotKey(null), ...unownedLegacyKeys()])) memory.set(owner, merged);
  }
  rereadDevice();
  notifyAll();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const pushHandlers: Array<(owner: Owner, next: string[]) => void> = [];

export function toggleWatch(id: string) {
  if (current === null) rereadDevice();
  const ids = getWatchlistIds();
  const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  commit(next);
  pushWatchlist(next);
}

export function isWatched(id: string) {
  return getWatchlistIds().includes(id);
}

export function useWatchlist(): string[] {
  useDefaultWatchlistSync();
  const { session } = useAuth();
  const owner = session?.user.id ?? null;
  const snapshot = () => idsFor(owner);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export const findDefaultWatchlist = (lists: Watchlist[]): Watchlist | undefined =>
  lists.find((w) => w.name === DEFAULT_WATCHLIST_NAME && w.position === 0);

export function getWatchlistIds(): string[] {
  return idsFor(current);
}

export function commitWatchlist(next: string[]) {
  commit(next);
}

export function registerWatchlistPush(handler: (owner: Owner, next: string[]) => void): () => void {
  pushHandlers.push(handler);
  return () => {
    const index = pushHandlers.indexOf(handler);
    if (index !== -1) pushHandlers.splice(index, 1);
  };
}

export function pushWatchlist(next: string[]) {
  pushHandlers[pushHandlers.length - 1]?.(current, next);
}

export const mergeIds = (remote: string[], local: string[]): string[] => [
  ...remote,
  ...local.filter((x) => !remote.includes(x)),
];
