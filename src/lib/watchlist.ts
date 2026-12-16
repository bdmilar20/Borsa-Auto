import { useSyncExternalStore } from "react";
import { useDefaultWatchlistSync } from "@/hooks/use-default-watchlist-sync";
import {
  DEFAULT_WATCHLIST_NAME,
  type Watchlist,
} from "@/lib/preferences";

/**
 * The set of car ids the user is tracking.
 *
 * This is a module-level store rather than a hook holding its own state, because
 * the star control in the screener, the rail in the sidebar and the button on
 * the car page all have to reflect the same list — a per-component `useState`
 * would give each of them a private copy that silently drifts. `useSyncExternal-
 * Store` keeps them in step without threading a provider through the tree.
 *
 * This is the "default watchlist" (name "Watchlist", position 0 in
 * `user_watchlists`). Signed out, or before the migration is applied, it is
 * localStorage only. Signed in with the table present, `useWatchlist` merges the
 * remote list in once per user and `toggleWatch` pushes every change back.
 */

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
  // The snapshot identity has to change exactly when the contents do —
  // useSyncExternalStore compares by reference to decide whether to re-render.
  ids = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable; the list still works for this session.
  }
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Registered by a mounted `useWatchlist` when remote sync is live; null otherwise. */
let push: ((next: string[]) => void) | null = null;

export function toggleWatch(id: string) {
  const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  commit(next);
  push?.(next);
}

export function isWatched(id: string) {
  return ids.includes(id);
}

/** Subscribe to the watchlist. Re-renders only when the list actually changes. */
export function useWatchlist(): string[] {
  useDefaultWatchlistSync();
  return useSyncExternalStore(subscribe, () => ids, () => ids);
}

export const findDefaultWatchlist = (lists: Watchlist[]): Watchlist | undefined =>
  lists.find((w) => w.name === DEFAULT_WATCHLIST_NAME && w.position === 0);

/**
 * The local ids to merge into `userId`'s remote list: all of them when the local
 * copy was never tied to an account or belongs to this user; none when it
 * mirrors someone else's list (another person signed in on this browser).
 */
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

/** Union keeping `remote` order first, then local-only additions. */
export const mergeIds = (remote: string[], local: string[]): string[] => [
  ...remote,
  ...local.filter((x) => !remote.includes(x)),
];
