import { useMemo } from "react";
import { Link } from "react-router-dom";
import Panel from "@/components/dashboard/Panel";
import { usePanelFrame } from "@/components/dashboard/panelFrame";
import CarIdentity from "@/components/dashboard/CarIdentity";
import PersonalisedNote from "@/components/dashboard/PersonalisedNote";
import DeltaBadge from "@/components/shared/DeltaBadge";
import PanelMessage from "@/components/shared/PanelMessage";
import Sparkline from "@/components/shared/Sparkline";
import WatchStar from "@/components/shared/WatchStar";
import { useMarketModels } from "@/lib/auctionsQueries";
import { MIN_ENDPOINT_SALES, isChangeMeasurable, type MarketModel } from "@/lib/marketModel";
import { RangeKey, changeOver, formatUsd, monthsIn, toPercentChange, windowOf } from "@/lib/marketMetrics";
import { toInterests, usePreferences } from "@/lib/preferences";
import { filterToInterests, rankByRelevance } from "@/lib/relevance";
import { useWatchlist } from "@/lib/watchlist";
import { cn } from "@/lib/utils";

const SUGGESTION_COUNT = 8;
/** Rows past this show only from `xl`, where the column is tall enough to use them. */
const BASE_ROWS = 4;

/**
 * One tracked (or suggested) model: identity, trend over the window, price and
 * change. The row is a real link; the star is its sibling so the two never nest.
 * Below `sm` the sparkline goes and the name may wrap, so a name is never cut to
 * "Mercedes-B…".
 */
const Row = ({
  car,
  months,
  extra = false,
}: {
  car: MarketModel;
  months: number;
  /** Hidden below `xl`; the column only has room for it on wide screens. */
  extra?: boolean;
}) => {
  // Null where too few sales sit at either end of the window: the same dash the screener shows.
  const change = isChangeMeasurable(car, months) ? changeOver(car.priceHistory, months) : null;
  return (
    <li
      className={cn(
        "group flex min-h-[var(--dash-row)] items-center border-b border-border transition-colors last:border-0 hover:bg-surface-hover focus-within:bg-surface-hover",
        extra && "max-xl:hidden",
      )}
    >
      <Link
        to={`/car/${car.id}`}
        className="flex min-w-0 flex-1 items-center gap-3 py-1.5 pl-[var(--dash-pad)] pr-1 focus-visible:outline-none"
      >
        <CarIdentity car={car} wrapName />
        <span className="ml-auto flex shrink-0 items-center gap-3">
          <span className="hidden sm:block">
            <Sparkline
              data={toPercentChange(windowOf(car.priceHistory, months))}
              positive={change === null ? null : change >= 0}
              width={56}
              height={22}
            />
          </span>
          <span className="w-[76px] text-right font-mono tabular-nums">
            <span className="block text-[13px] font-medium leading-tight text-foreground">{formatUsd(car.avgPrice)}</span>
            {change === null ? (
              <span
                className="block text-[11px] leading-tight text-muted-foreground"
                title={`Fewer than ${MIN_ENDPOINT_SALES} sales at one end of this window`}
              >
                —
              </span>
            ) : (
              <DeltaBadge value={change} showArrow={false} className="block text-[11px] leading-tight" />
            )}
          </span>
        </span>
      </Link>
      <WatchStar
        carId={car.id}
        label={`${car.make} ${car.model}`}
        className="mr-[calc(var(--dash-pad)/2)] shrink-0"
      />
    </li>
  );
};

const SubHeader = ({ children }: { children: string }) => (
  <div className="flex h-7 items-center justify-between border-y border-border bg-surface px-[var(--dash-pad)]">
    <h3 className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{children}</h3>
    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Price · Chg</span>
  </div>
);

/**
 * The user's tracked models as a full-height column beside the index (Koyfin's
 * watchlist). Under them, a "trending" list fills the column on wide screens:
 * the user's own makes when they gave interests, otherwise the most traded
 * models. When nothing is tracked, that same list is the body, with a one-click
 * star on each row.
 */
const WatchlistPanel = ({ range, className }: { range: RangeKey; className?: string }) => {
  const watchlist = useWatchlist();
  const frame = usePanelFrame();
  const months = monthsIn(range);
  const { data: models = [], isLoading } = useMarketModels();
  const { preferences } = usePreferences();
  const personalised = preferences.interestsMakes.length + preferences.interestsEras.length > 0;

  // Ids that no longer resolve (renamed models, pre-live mock ids) drop out
  // silently rather than rendering as broken rows.
  const tracked = useMemo(() => {
    const byId = new Map(models.map((m) => [m.id, m]));
    return watchlist.map((id) => byId.get(id)).filter((m): m is MarketModel => Boolean(m));
  }, [watchlist, models]);

  const suggestions = useMemo(() => {
    const interests = toInterests(preferences);
    const taken = new Set(tracked.map((m) => m.id));
    const pool = models.filter((m) => !taken.has(m.id));
    // With interests, narrow to them; if that leaves too few, fall back to the whole market.
    const narrowed = personalised ? filterToInterests(pool, interests) : pool;
    const source = narrowed.length >= 3 ? narrowed : pool;
    return rankByRelevance(source, interests).slice(0, SUGGESTION_COUNT);
  }, [tracked, models, preferences, personalised]);

  const suggestionLabel = !personalised
    ? "Most traded · 12 mo"
    : preferences.interestsMakes.length > 0
      ? "Trending in your makes"
      : "Trending in your eras";

  const note = personalised && <PersonalisedNote className="border-t border-border px-[var(--dash-pad)] py-2" />;

  return (
    <Panel
      id="watchlist-heading"
      title="WATCHLIST"
      meta={tracked.length > 0 ? `${tracked.length} tracked` : undefined}
      className={className}
      bodyClassName="relative"
    >
      <div className={frame === "grid" ? "absolute inset-0 overflow-y-auto" : "max-h-[560px] overflow-y-auto"}>
        {isLoading && tracked.length === 0 ? (
          <PanelMessage busy className="m-4 border-0">
            Loading market data…
          </PanelMessage>
        ) : tracked.length > 0 ? (
          <>
            <ul>
              {tracked.map((car) => (
                <Row key={car.id} car={car} months={months} />
              ))}
            </ul>
            {suggestions.length > 0 && (
              <>
                <SubHeader>{suggestionLabel}</SubHeader>
                <ul>
                  {suggestions.map((car, i) => (
                    <Row key={car.id} car={car} months={months} extra={i >= BASE_ROWS} />
                  ))}
                </ul>
              </>
            )}
            {note}
          </>
        ) : suggestions.length > 0 ? (
          <>
            <p className="border-b border-border px-[var(--dash-pad)] py-3 text-[12px] leading-relaxed text-muted-foreground">
              Nothing tracked yet. Star a model to follow its price here. These trade most often
              {personalised ? ", weighted to what you follow" : ""}:
            </p>
            <ul>
              {suggestions.map((car, i) => (
                <Row key={car.id} car={car} months={months} extra={i >= BASE_ROWS + 1} />
              ))}
            </ul>
            {note}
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
