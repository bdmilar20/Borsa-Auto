import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/useAuth";
import {
  DEFAULT_WATCHLIST_NAME,
  useSaveWatchlist,
  useWatchlists,
  type Watchlist,
} from "@/lib/preferences";
import { reportError } from "@/lib/reportError";
import {
  WATCHLIST_OWNER_KEY,
  commitWatchlist,
  findDefaultWatchlist,
  getWatchlistIds,
  localIdsFor,
  mergeIds,
  pushWatchlist,
  registerWatchlistPush,
} from "@/lib/watchlist";

export function useDefaultWatchlistSync() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { watchlists, source, isSuccess } = useWatchlists();
  const save = useSaveWatchlist();
  const saveRef = useRef(save.mutate);
  saveRef.current = save.mutate;
  const defaultRef = useRef<Watchlist | undefined>();
  defaultRef.current = findDefaultWatchlist(watchlists);
  const hydratedFor = useRef<string | null>(null);

  const live = Boolean(userId) && isSuccess && source === "supabase";

  useEffect(() => {
    if (!live) return;
    return registerWatchlistPush((next: string[]) => {
      saveRef.current({
        id: defaultRef.current?.id,
        name: DEFAULT_WATCHLIST_NAME,
        modelSlugs: next,
        position: 0,
      });
    });
  }, [live]);

  useEffect(() => {
    if (!live || !userId || hydratedFor.current === userId) return;
    hydratedFor.current = userId;
    const remote = defaultRef.current?.modelSlugs ?? [];
    let owner: string | null = null;
    try {
      owner = window.localStorage.getItem(WATCHLIST_OWNER_KEY);
      window.localStorage.setItem(WATCHLIST_OWNER_KEY, userId);
    } catch (error) {
      reportError("watchlist.owner", error);
    }
    const current = getWatchlistIds();
    const merged = mergeIds(remote, localIdsFor(owner, userId, current));
    const same = merged.length === current.length && merged.every((x, i) => x === current[i]);
    if (!same) commitWatchlist(merged);
    if (merged.length !== remote.length) pushWatchlist(merged);
  }, [live, userId]);
}
