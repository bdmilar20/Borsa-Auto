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

function hasLegacy(owner: Owner): boolean {
  try {
    return (
      Boolean(window.localStorage.getItem(LEGACY_KEY)) &&
      (window.localStorage.getItem(LEGACY_OWNER_KEY) || null) === owner
    );
  } catch {
    return false;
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

function load(owner: Owner): string[] {
  const own = readIds(slotKey(owner));
  return hasLegacy(owner) ? mergeIds(own, readIds(LEGACY_KEY)) : own;
}

function store(owner: Owner, ids: string[], replaced: string[] = []): boolean {
  try {
    const keys = hasLegacy(owner) ? [...replaced, LEGACY_KEY, LEGACY_OWNER_KEY] : replaced;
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
const listeners = new Set<() => void>();

const notifyAll = () => listeners.forEach((notify) => notify());

function idsFor(owner: Owner): string[] {
  const known = memory.get(owner);
  if (known) return known;
  const loaded = load(owner);
  memory.set(owner, loaded);
  return loaded;
}

function commit(next: string[]) {
  memory.set(current, next);
  store(current, next);
  notifyAll();
}

function claimDeviceIds(owner: string) {
  const device = idsFor(null);
  if (device.length === 0) return;
  const merged = mergeIds(idsFor(owner), device);
  const legacy = hasLegacy(null) ? [LEGACY_KEY, LEGACY_OWNER_KEY] : [];
  if (!store(owner, merged, [slotKey(null), ...legacy]) && load(null).length > 0) return;
  memory.set(null, []);
  memory.set(owner, merged);
}

export function setWatchlistOwner(owner: Owner) {
  if (owner === current) return;
  current = owner;
  if (owner !== null) {
    claimDeviceIds(owner);
    if (hasLegacy(owner)) store(owner, idsFor(owner));
  }
  notifyAll();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const pushHandlers: Array<(owner: Owner, next: string[]) => void> = [];

export function toggleWatch(id: string) {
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
