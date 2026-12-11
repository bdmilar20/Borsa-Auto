import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import QuotedDelta from "@/components/shared/QuotedDelta";
import ModelThumb from "@/components/shared/ModelThumb";
import SectionLabel from "@/components/shared/SectionLabel";
import Sparkline from "@/components/shared/Sparkline";
import { formatUsd, toPercentChange, windowOf } from "@/lib/marketMetrics";
import { quotedChange, type MarketModel } from "@/lib/marketModel";

/**
 * The same marque's three models closest in price that still trade, each with
 * its change and sparkline over the page's window. No editorial "similar
 * cars" exist in the data, so this is the honest stand-in.
 */
const SimilarCars = ({ car, models, months }: { car: MarketModel; models: MarketModel[]; months: number }) => {
  const navigate = useNavigate();
  const make = car.make;
  const cars = useMemo(
    () =>
      models
        .filter((c) => c.make === car.make && c.id !== car.id && c.auctionVolume > 0)
        .sort((a, b) => Math.abs(a.avgPrice - car.avgPrice) - Math.abs(b.avgPrice - car.avgPrice))
        .slice(0, 3),
    [models, car],
  );
  if (cars.length === 0) return null;
  return (
    <div className="mt-8">
      <SectionLabel className="mb-3">MORE FROM {make.toUpperCase()} AT A SIMILAR PRICE</SectionLabel>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cars.map(sc => {
          const change = quotedChange(sc, months);
          return (
          <div
            key={sc.id}
            role="link"
            tabIndex={0}
            onClick={() => navigate(`/car/${sc.id}`)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                navigate(`/car/${sc.id}`);
              }
            }}
            className="cursor-pointer rounded-xl border border-border bg-card p-5 transition-colors duration-150 hover:border-border-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            {/* A small thumbnail beside the title, like the lists: a full-width
                image would leave cards without a photo mostly empty. */}
            <div className="mb-2 flex items-start gap-3">
              <ModelThumb slug={sc.id} make={sc.make} className="w-16 shrink-0" />
              <div className="min-w-0">
                <p className="mb-1 text-[15px] font-medium text-foreground">{sc.make} {sc.model}</p>
                <p className="text-xs text-muted-foreground">{sc.yearStart}–{sc.yearEnd}</p>
              </div>
            </div>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-lg font-semibold tabular-nums text-foreground">{formatUsd(sc.avgPrice)}</p>
                <QuotedDelta value={change} className="text-xs" />
              </div>
              <Sparkline
                data={toPercentChange(windowOf(sc.priceHistory, months))}
                positive={change === null ? null : change >= 0}
                width={40}
                height={20}
              />
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
};

export default SimilarCars;
