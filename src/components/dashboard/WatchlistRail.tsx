import { useNavigate } from "react-router-dom";
import SectionLabel from "@/components/shared/SectionLabel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import WatchStar from "@/components/shared/WatchStar";
import Sparkline from "@/components/shared/Sparkline";
import { useMarketModels } from "@/lib/auctionsQueries";
import type { MarketModel } from "@/lib/marketModel";
import { useWatchlist } from "@/lib/watchlist";
import {
  RangeKey,
  changeOver,
  formatUsd,
  monthsIn,
  toPercentChange,
  windowOf,
} from "@/lib/marketMetrics";

/**
 * The user's tracked models, in the sidebar where they are visible on arrival.
 *
 * Watchlists already existed but lived behind a tab on the garage page and reset
 * on every reload, which meant nobody could build one worth returning to. This
 * reads the persisted list and follows the dashboard's time range like the rest
 * of the page.
 */
const WatchlistRail = ({ range }: { range: RangeKey }) => {
  const navigate = useNavigate();
  const watchlist = useWatchlist();
  const months = monthsIn(range);
  const { data: models = [] } = useMarketModels();

  // Ids that no longer resolve (models renamed, or pre-live mock ids) drop out
  // silently rather than rendering as broken rows.
  const tracked = watchlist
    .map((id) => models.find((c) => c.id === id))
    .filter((c): c is MarketModel => Boolean(c));

  return (
    <section aria-labelledby="watchlist-heading">
      <div className="mb-3 flex items-baseline justify-between">
        <SectionLabel id="watchlist-heading">WATCHLIST</SectionLabel>
        {tracked.length > 0 && (
          <span className="text-[11px] tabular-nums text-muted-foreground">{tracked.length}</span>
        )}
      </div>

      {tracked.length === 0 ? (
        // Written as a sentence, not an illustrated empty state. It has one job:
        // say what to do next.
        <p className="rounded-xl border border-dashed border-border px-3 py-4 text-[12px] leading-relaxed text-muted-foreground">
          Star a model in the screener and it will show up here — price, movement
          and trend, on every visit.
        </p>
      ) : (
        <div className="space-y-1">
          {tracked.map((car) => {
            const change = changeOver(car.priceHistory, months);
            return (
              <div
                key={car.id}
                role="link"
                tabIndex={0}
                onClick={() => navigate(`/car/${car.id}`)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    navigate(`/car/${car.id}`);
                  }
                }}
                className="group cursor-pointer rounded-lg px-2 py-2 transition-colors duration-150 hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-none"
              >
                {/* Two rows rather than one: at 300px the sidebar cannot fit a
                    name, a price, a chart and a delta side by side, and the
                    single-row version clipped every model to "Porsche 911…". */}
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 truncate text-[13px] leading-tight text-foreground">
                    {car.make} {car.model}
                  </p>
                  <WatchStar
                    carId={car.id}
                    label={`${car.make} ${car.model}`}
                    className="-mt-0.5 shrink-0"
                  />
                </div>

                <div className="mt-1 flex items-center gap-2.5">
                  <p className="tabular-nums text-[12px] text-muted-foreground">
                    {formatUsd(car.avgPrice)}
                  </p>
                  <Sparkline
                    data={toPercentChange(windowOf(car.priceHistory, months))}
                    positive={change >= 0}
                    width={44}
                    height={18}
                  />
                  <DeltaBadge
                    value={change}
                    showArrow={false}
                    className="ml-auto text-[12px]"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default WatchlistRail;
