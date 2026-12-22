import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/useAuth";
import {
  DEFAULT_WATCHLIST_NAME,
  newId,
  useSaveWatchlist,
  useWatchlists,
  type Watchlist,
} from "@/lib/preferences";
import {
  commitWatchlist,
  findDefaultWatchlist,
  getWatchlistIds,
  hasWatchlistPush,
  mergeIds,
  pushWatchlist,
  registerWatchlistPush,
  setWatchlistOwner,
} from "@/lib/watchlist";

function mergeRemote(remote: string[]) {
  const current = getWatchlistIds();
  const merged = mergeIds(remote, current);
  const same = merged.length === current.length && merged.every((x, i) => x === current[i]);
  if (!same) commitWatchlist(merged);
  if (merged.length !== remote.length) pushWatchlist(merged);
}

export function useDefaultWatchlistSync() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { watchlists, source } = useWatchlists();
  const save = useSaveWatchlist();
  const saveRef = useRef(save.mutate);
  saveRef.current = save.mutate;
  const defaultRef = useRef<Watchlist | undefined>();
  defaultRef.current = findDefaultWatchlist(watchlists);

  const live = Boolean(userId) && source === "supabase";

  useEffect(() => setWatchlistOwner(userId ?? null), [userId]);

  useEffect(() => {
    if (!live) return;
    const alreadyMerged = hasWatchlistPush();
    const firstListId = newId();
    const unregister = registerWatchlistPush((owner, next) => {
      if (owner !== userId) return;
      saveRef.current({
        id: defaultRef.current?.id ?? firstListId,
        name: DEFAULT_WATCHLIST_NAME,
        modelSlugs: next,
        position: 0,
      });
    });
    if (!alreadyMerged) mergeRemote(defaultRef.current?.modelSlugs ?? []);
    return unregister;
  }, [live, userId]);
}
