import { useSyncExternalStore } from "react";
import { useDefaultWatchlistSync } from "@/hooks/use-default-watchlist-sync";
import {
  DEFAULT_WATCHLIST_NAME,
  type Watchlist,
} from "@/lib/preferences";


const KEY = "borsa.watchlist.v1";
export const WATCHLIST_OWNER_KEY = "borsa.watchlist.owner.v1";

function read(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

let ids: string[] = read();
const listeners = new Set<() => void>();

function commit(next: string[]) {
  ids = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
  }
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let push: ((next: string[]) => void) | null = null;

export function toggleWatch(id: string) {
  const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  commit(next);
  push?.(next);
}

export function isWatched(id: string) {
  return ids.includes(id);
}

export function useWatchlist(): string[] {
  useDefaultWatchlistSync();
  return useSyncExternalStore(subscribe, () => ids, () => ids);
}

export const findDefaultWatchlist = (lists: Watchlist[]): Watchlist | undefined =>
  lists.find((w) => w.name === DEFAULT_WATCHLIST_NAME && w.position === 0);

export const localIdsFor = (owner: string | null, userId: string, local: string[]): string[] =>
  owner && owner !== userId ? [] : local;

export function getWatchlistIds(): string[] {
  return ids;
}

export function commitWatchlist(next: string[]) {
  commit(next);
}

export function registerWatchlistPush(handler: (next: string[]) => void): () => void {
  push = handler;
  return () => {
    if (push === handler) push = null;
  };
}

export function pushWatchlist(next: string[]) {
  push?.(next);
}

export const mergeIds = (remote: string[], local: string[]): string[] => [
  ...remote,
  ...local.filter((x) => !remote.includes(x)),
];
