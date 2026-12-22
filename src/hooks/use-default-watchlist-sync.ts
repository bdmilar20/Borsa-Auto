import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { isDefaultWatchlist, saveStars, useEdit, useWatchlists, type Stars, type Watchlist } from "@/lib/preferences";
import { queryKeys } from "@/lib/queryKeys";
import { useAuth } from "@/lib/useAuth";
import { claimStars, forgetStars, onStarsSavedElsewhere, readStars, useStars } from "@/lib/watchlist";

export function useDefaultWatchlistSync() {
  const userId = useAuth().session?.user.id;
  const qc = useQueryClient();
  const stars = useStars(userId ?? null);
  const { watchlists, source } = useWatchlists();
  const { mutate } = useEdit<void, Watchlist[]>(queryKeys.watchlists(userId), async () => {
    if (!userId) throw new Error("Stars sync needs an account");
    const sent: Stars = readStars(userId);
    const saved = await saveStars(userId, sent);
    return { value: () => saved, source: "supabase", confirmed: () => forgetStars(userId, sent) };
  }, { mutationKey: queryKeys.stars(userId) });

  const unsettled = Object.keys(stars).length > 0 || watchlists.filter(isDefaultWatchlist).length > 1;
  const due = Boolean(userId) && source === "supabase" && unsettled;

  useEffect(() => {
    if (userId) void claimStars(userId);
  }, [userId]);

  useEffect(() => {
    if (due) mutate();
  }, [due, stars, mutate]);

  useEffect(() => {
    if (!userId) return;
    return onStarsSavedElsewhere(userId, () => void qc.invalidateQueries({ queryKey: queryKeys.watchlists(userId) }));
  }, [qc, userId]);
}
