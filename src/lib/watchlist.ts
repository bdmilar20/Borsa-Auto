import { useMemo, useSyncExternalStore } from "react";
import { claimDevice, deviceKey, readDevice, updateDevice, type Owner } from "@/lib/deviceStore";
import { applyStars, defaultSlugs, useWatchlists, type Stars } from "@/lib/preferences";
import { reportError } from "@/lib/reportError";
import { useAuth } from "@/lib/useAuth";

const unwritten = new Map<Owner, Stars>();
const refused = new Set<Owner>();
const listeners = new Set<() => void>();
const notifyAll = () => listeners.forEach((notify) => notify());

const pick = (stars: unknown, keep: (slug: string, on: boolean) => boolean): Stars =>
  Object.fromEntries(Object.entries(stars ?? {}).filter(([slug, on]) => typeof on === "boolean" && keep(slug, on)));

const orNothing = (stars: Stars) => (Object.keys(stars).length > 0 ? stars : null);

export const readStars = (owner: Owner): Stars => ({
  ...pick(readDevice("stars", owner), () => true),
  ...unwritten.get(owner),
});

export async function setWatched(owner: Owner, id: string, watched: boolean) {
  unwritten.set(owner, { ...unwritten.get(owner), [id]: watched });
  notifyAll();
  try {
    let written: Stars = {};
    await updateDevice("stars", owner, (saved) => {
      written = { ...pick(saved, () => true), ...unwritten.get(owner) };
      return orNothing(pick(written, (_slug, on) => on || owner !== null));
    });
    unwritten.set(owner, pick(unwritten.get(owner), (slug, on) => written[slug] !== on));
    refused.delete(owner);
  } catch (error) {
    refused.add(owner);
    reportError("watchlist.device", error);
  }
  notifyAll();
}

export async function forgetStars(owner: string, saved: Stars) {
  const isOpen = (slug: string, on: boolean) => saved[slug] !== on;
  unwritten.set(owner, pick(unwritten.get(owner), isOpen));
  try {
    await updateDevice("stars", owner, (stars) => orNothing(pick(stars, isOpen)));
  } catch (error) {
    reportError("watchlist.device", error);
  }
  notifyAll();
}

export const useStarsRefused = (owner: Owner) =>
  useSyncExternalStore(subscribe, () => refused.has(owner) && orNothing(unwritten.get(owner) ?? {}) !== null);

export async function claimStars(owner: string) {
  await claimDevice("stars", owner, (own, unowned) => ({ ...pick(unowned, (_slug, on) => on), ...pick(own, () => true) }));
  notifyAll();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useStars(owner: Owner): Stars {
  const snapshot = () => JSON.stringify(readStars(owner));
  const stars = useSyncExternalStore(subscribe, snapshot, snapshot);
  return useMemo(() => JSON.parse(stars), [stars]);
}

export function useWatchlist(): string[] {
  const owner = useAuth().session?.user.id ?? null;
  const { watchlists } = useWatchlists();
  const stars = useStars(owner);
  return useMemo(() => applyStars(defaultSlugs(watchlists), stars), [watchlists, stars]);
}

export function onStarsSavedElsewhere(owner: string, run: () => void) {
  const listener = ({ key }: StorageEvent) => {
    if (key === deviceKey("stars", owner)) run();
  };
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}
