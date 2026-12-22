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

function readIds(key: string): string[] | null {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : null;
  } catch {
    return null;
  }
}

const loadDevice = (): string[] =>
  [slotKey(null), ...unownedLegacyKeys()].map((key) => readIds(key) ?? []).reduce(mergeIds, []);

const load = (owner: Owner): string[] | null => (owner === null ? loadDevice() : readIds(slotKey(owner)));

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

interface Slot {
  ids: string[];
  onDisk: string[];
}

const slots = new Map<Owner, Slot>();
let current: Owner = null;
const listeners = new Set<() => void>();

const notifyAll = () => listeners.forEach((notify) => notify());

function slotFor(owner: Owner): Slot {
  const known = slots.get(owner);
  if (known) return known;
  const ids = load(owner) ?? [];
  const slot = { ids, onDisk: ids };
  slots.set(owner, slot);
  return slot;
}

const idsFor = (owner: Owner): string[] => slotFor(owner).ids;

function reread(owner: Owner) {
  const { ids, onDisk } = slotFor(owner);
  const stored = load(owner);
  if (stored === null) return;
  const kept = ids.filter((id) => stored.includes(id) || !onDisk.includes(id));
  slots.set(owner, { ids: mergeIds(kept, stored.filter((id) => !onDisk.includes(id))), onDisk: stored });
}

function commit(owner: Owner, next: string[]) {
  const saved = store(owner, next, owner === null ? unownedLegacyKeys() : []);
  slots.set(owner, { ids: next, onDisk: saved ? next : slotFor(owner).onDisk });
  notifyAll();
}

function claimDevice(owner: string) {
  const device = loadDevice();
  if (device.length === 0) return;
  const ids = mergeIds(idsFor(owner), device);
  if (store(owner, ids, [slotKey(null), ...unownedLegacyKeys()])) slots.set(owner, { ids, onDisk: ids });
}

export function setWatchlistOwner(owner: Owner) {
  if (owner === current) return;
  current = owner;
  if (owner !== null) {
    reread(owner);
    claimDevice(owner);
  }
  reread(null);
  notifyAll();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const pushHandlers: Array<(owner: Owner, next: string[]) => void> = [];

export function toggleWatch(id: string, owner: Owner = current) {
  const watched = isWatched(id, owner);
  reread(owner);
  const others = idsFor(owner).filter((x) => x !== id);
  const next = watched ? others : [...others, id];
  commit(owner, next);
  pushWatchlist(next, owner);
}

export function isWatched(id: string, owner: Owner = current) {
  return idsFor(owner).includes(id);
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
  commit(current, next);
}

export const hasWatchlistPush = () => pushHandlers.length > 0;

export function registerWatchlistPush(handler: (owner: Owner, next: string[]) => void): () => void {
  pushHandlers.push(handler);
  return () => {
    const index = pushHandlers.indexOf(handler);
    if (index !== -1) pushHandlers.splice(index, 1);
  };
}

export function pushWatchlist(next: string[], owner: Owner = current) {
  pushHandlers[pushHandlers.length - 1]?.(owner, next);
}

export const mergeIds = (remote: string[], local: string[]): string[] => [
  ...remote,
  ...local.filter((x) => !remote.includes(x)),
];
