import { useMemo } from "react";
import { Link } from "react-router-dom";
import Panel from "@/components/dashboard/Panel";
import CarIdentity from "@/components/dashboard/CarIdentity";
import DeltaBadge from "@/components/shared/DeltaBadge";
import PanelMessage from "@/components/shared/PanelMessage";
import Sparkline from "@/components/shared/Sparkline";
import WatchStar from "@/components/shared/WatchStar";
import { useMarketModels } from "@/lib/auctionsQueries";
import type { MarketModel } from "@/lib/marketModel";
import { RangeKey, changeOver, formatUsd, monthsIn, toPercentChange, windowOf } from "@/lib/marketMetrics";
import { toInterests, usePreferences } from "@/lib/preferences";
import { rankByRelevance } from "@/lib/relevance";
import { useWatchlist } from "@/lib/watchlist";
import { cn } from "@/lib/utils";

const SUGGESTION_COUNT = 5;

/**
 * One tracked (or suggested) model: identity, trend over the window, price and
 * change. The row is a real link; the star is its sibling so the two never nest.
 */
const Row = ({ car, months, revealStar }: { car: MarketModel; months: number; revealStar: boolean }) => {
  const change = changeOver(car.priceHistory, months);
  return (
    <li className="group flex min-h-[var(--dash-row)] items-center border-b border-border transition-colors last:border-0 hover:bg-surface-hover focus-within:bg-surface-hover">
      <Link
        to={`/car/${car.id}`}
        className="flex min-w-0 flex-1 items-center gap-3 py-1.5 pl-[var(--dash-pad)] pr-1 focus-visible:outline-none"
      >
        <CarIdentity car={car} />
        <span className="ml-auto flex shrink-0 items-center gap-3">
          <Sparkline
            data={toPercentChange(windowOf(car.priceHistory, months))}
            positive={change >= 0}
            width={56}
            height={22}
          />
          <span className="w-[76px] text-right font-mono tabular-nums">
            <span className="block text-[13px] font-medium leading-tight text-foreground">{formatUsd(car.avgPrice)}</span>
            <DeltaBadge value={change} showArrow={false} className="block text-[11px] leading-tight" />
          </span>
        </span>
      </Link>
      <WatchStar
        carId={car.id}
        label={`${car.make} ${car.model}`}
        revealOnHover={revealStar}
        className="mr-[calc(var(--dash-pad)/2)] shrink-0"
      />
    </li>
  );
};

/**
 * The user's tracked models as a full-height column beside the index (Koyfin's
 * watchlist). When nothing is tracked it suggests the five most liquid models,
 * ranked for the user's interests, with a one-click star.
 */
const WatchlistPanel = ({ range, className }: { range: RangeKey; className?: string }) => {
  const watchlist = useWatchlist();
  const months = monthsIn(range);
  const { data: models = [], isLoading } = useMarketModels();
  const { preferences } = usePreferences();

  // Ids that no longer resolve (renamed models, pre-live mock ids) drop out
  // silently rather than rendering as broken rows.
  const tracked = useMemo(() => {
    const byId = new Map(models.map((m) => [m.id, m]));
    return watchlist.map((id) => byId.get(id)).filter((m): m is MarketModel => Boolean(m));
  }, [watchlist, models]);

  const suggestions = useMemo(
    () => (tracked.length === 0 ? rankByRelevance(models, toInterests(preferences)).slice(0, SUGGESTION_COUNT) : []),
    [tracked.length, models, preferences],
  );

  return (
    <Panel
      id="watchlist-heading"
      title="WATCHLIST"
      meta={tracked.length > 0 ? `${tracked.length} tracked` : undefined}
      className={cn("xl:min-h-[420px]", className)}
      bodyClassName="relative"
    >
      <div className="max-h-[520px] overflow-y-auto xl:absolute xl:inset-0 xl:max-h-none">
        {tracked.length > 0 ? (
          <ul>
            {tracked.map((car) => (
              <Row key={car.id} car={car} months={months} revealStar={false} />
            ))}
          </ul>
        ) : isLoading ? (
          <PanelMessage busy className="m-4 border-0">
            Loading market data…
          </PanelMessage>
        ) : suggestions.length > 0 ? (
          <>
            <p className="border-b border-border px-[var(--dash-pad)] py-3 text-[12px] leading-relaxed text-muted-foreground">
              Nothing tracked yet. Star a model to follow its price here. These trade most often
              {preferences.interestsMakes.length + preferences.interestsEras.length > 0 ? ", weighted to what you follow" : ""}:
            </p>
            <ul>
              {suggestions.map((car) => (
                <Row key={car.id} car={car} months={months} revealStar={false} />
              ))}
            </ul>
          </>
        ) : (
          <PanelMessage className="m-4 border-0">
            Star a model in the screener and it will show up here.
          </PanelMessage>
        )}
      </div>
    </Panel>
  );
};

export default WatchlistPanel;
