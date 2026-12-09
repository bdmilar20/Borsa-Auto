import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Panel from "@/components/dashboard/Panel";
import CarIdentity from "@/components/dashboard/CarIdentity";
import DeltaBadge from "@/components/shared/DeltaBadge";
import PanelMessage from "@/components/shared/PanelMessage";
import Sparkline from "@/components/shared/Sparkline";
import WatchStar from "@/components/shared/WatchStar";
import { useMarketModels } from "@/lib/auctionsQueries";
import { MIN_SALES_FOR_RANKING, type MarketModel } from "@/lib/marketModel";
import { RangeKey, changeOver, formatUsd, monthsIn, rangeLabel, toPercentChange, windowOf } from "@/lib/marketMetrics";
import { filterToInterests, isMoverEligible } from "@/lib/relevance";
import { toInterests, usePreferences } from "@/lib/preferences";
import PersonalisedNote from "@/components/dashboard/PersonalisedNote";
import { cn } from "@/lib/utils";

/** Five a side by default; wide screens have the height for ten. Extra rows are display:none below 1920. */
const PER_SIDE = 10;
const BASE_ROWS = 5;

interface Mover {
  car: MarketModel;
  change: number;
}

const MoverList = ({
  label,
  empty,
  movers,
  months,
}: {
  label: string;
  empty: string;
  movers: Mover[];
  months: number;
}) => (
  <div className="min-w-0">
    <div className="flex h-7 items-center justify-between border-b border-border bg-surface px-[var(--dash-pad)]">
      <h3 className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</h3>
      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Price · Chg</span>
    </div>
    {movers.length === 0 ? (
      <p className="px-[var(--dash-pad)] py-6 text-center text-xs text-muted-foreground">{empty}</p>
    ) : (
      <ol>
        {movers.map(({ car, change }, i) => (
          <li
            key={car.id}
            className={cn(
              "group flex min-h-[var(--dash-row)] items-center border-b border-border transition-colors last:border-0 hover:bg-surface-hover focus-within:bg-surface-hover",
              i >= BASE_ROWS && "hidden min-[1920px]:flex",
            )}
          >
            <Link
              to={`/car/${car.id}`}
              className="flex min-w-0 flex-1 items-center gap-3 py-1.5 pl-[var(--dash-pad)] pr-1 focus-visible:outline-none"
            >
              <span className="w-3 shrink-0 text-right font-mono text-[10.5px] tabular-nums text-muted-foreground">
                {i + 1}
              </span>
              <CarIdentity car={car} wrapName />
              <span className="ml-auto flex shrink-0 items-center gap-3">
                {/* Only where a column is wide enough to keep the name readable. */}
                <span className="hidden lg:max-xl:block min-[1920px]:block">
                  <Sparkline
                    data={toPercentChange(windowOf(car.priceHistory, months))}
                    positive={change >= 0}
                    width={48}
                    height={20}
                  />
                </span>
                <span className="w-[76px] text-right font-mono tabular-nums">
                  <span className="block text-[13px] font-medium leading-tight text-foreground">
                    {formatUsd(car.avgPrice)}
                  </span>
                  <DeltaBadge value={change} showArrow={false} className="block text-[11px] leading-tight" />
                </span>
              </span>
            </Link>
            <WatchStar
              carId={car.id}
              label={`${car.make} ${car.model}`}
              revealOnHover
              className="mr-[calc(var(--dash-pad)/2)] shrink-0"
            />
          </li>
        ))}
      </ol>
    )}
  </div>
);

/**
 * Gainers and decliners over the selected window, side by side.
 *
 * Eligibility is `isMoverEligible`: enough sales (MIN_SALES_FOR_RANKING) in the
 * last year, a real month of sales at the window's start rather than a carried
 * price, and a sanity cap on thin markets. That is what keeps a two-sale model's
 * +3000% and a mixed-up slug off a panel that claims to show the market's moves.
 */
const MarketMovers = ({ range, className }: { range: RangeKey; className?: string }) => {
  const months = monthsIn(range);
  const { data: models = [], isLoading, isError } = useMarketModels();
  const { preferences } = usePreferences();
  const interests = toInterests(preferences);
  const hasInterests = interests.makes.length + interests.eras.length > 0;
  // null until the user picks; then the choice wins over the data-driven default.
  const [choice, setChoice] = useState<"all" | "mine" | null>(null);

  const eligible = useMemo(() => models.filter((car) => isMoverEligible(car, months)), [models, months]);
  const mine = useMemo(
    () => (hasInterests ? filterToInterests(eligible, interests) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [eligible, hasInterests, preferences],
  );
  // Default to the user's makes only when there are enough of them to fill a list.
  const scope = hasInterests ? (choice ?? (mine.length >= 3 ? "mine" : "all")) : "all";

  const { gainers, losers } = useMemo(() => {
    const ranked: Mover[] = (scope === "mine" ? mine : eligible).map((car) => ({
      car,
      change: changeOver(car.priceHistory, months),
    }));
    return {
      gainers: ranked
        .filter((m) => m.change > 0)
        .sort((a, b) => b.change - a.change)
        .slice(0, PER_SIDE),
      losers: ranked
        .filter((m) => m.change < 0)
        .sort((a, b) => a.change - b.change)
        .slice(0, PER_SIDE),
    };
  }, [eligible, mine, scope, months]);

  const toggle = hasInterests && (
    <div role="group" aria-label="Show movers from" className="flex items-center gap-0.5">
      {(
        [
          ["all", "All"],
          ["mine", "Your makes"],
        ] as const
      ).map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={scope === key}
          onClick={() => setChoice(key)}
          className={cn(
            "px-2 py-0.5 font-mono text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            scope === key ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <Panel
      id="movers-heading"
      title="MARKET MOVERS"
      meta={`${rangeLabel(range)} · ${MIN_SALES_FOR_RANKING}+ sales in 12 mo`}
      actions={toggle || undefined}
      className={className}
    >
      {isLoading ? (
        <PanelMessage busy className="m-4 border-0">
          Loading market data…
        </PanelMessage>
      ) : isError ? (
        <PanelMessage className="m-4 border-0">Market data is unavailable right now.</PanelMessage>
      ) : gainers.length === 0 && losers.length === 0 ? (
        <PanelMessage className="m-4 border-0">
          No model has {MIN_SALES_FOR_RANKING}+ sales in the last year with a measurable move yet.
        </PanelMessage>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 md:divide-x md:divide-border">
          <MoverList label="Gainers" empty={`No gainers over ${rangeLabel(range)}`} movers={gainers} months={months} />
          <div className="min-w-0 border-t border-border md:border-t-0">
            <MoverList label="Decliners" empty={`No decliners over ${rangeLabel(range)}`} movers={losers} months={months} />
          </div>
        </div>
      )}
      {scope === "mine" && <PersonalisedNote className="border-t border-border px-[var(--dash-pad)] py-2" />}
    </Panel>
  );
};

export default MarketMovers;
