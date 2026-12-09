import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { cars } from "@/data/mockData";
import RangeBar from "@/components/shared/RangeBar";
import DeltaBadge from "@/components/shared/DeltaBadge";
import SectionLabel from "@/components/shared/SectionLabel";
import WatchStar from "@/components/shared/WatchStar";
import { RangeKey, changeOver, formatUsd, monthsIn, rangeLabel } from "@/lib/marketMetrics";

interface MarketMoversProps {
  range: RangeKey;
}

/**
 * The largest moves over the selected window, in either direction.
 *
 * This panel used to be `cars.slice(0, 4)` — the first four rows of the source
 * array, which is not a ranking of anything. It claimed to show movers while
 * omitting the actual leaders. Ranking by absolute change is what "mover" means
 * on a trading desk, and it lets a sharp decline earn a slot on merit rather
 * than reserving one for it.
 */
/* Four movers by default; wide windows reveal the 5th and 6th as extra columns
   rather than stretching four cards. Hidden cards are display:none, so they are
   not focusable. */
const MAX_MOVERS = 6;
const moverVisibility = ["", "", "", "", "hidden min-[1800px]:flex", "hidden min-[2200px]:flex"];

const MarketMovers = ({ range }: MarketMoversProps) => {
  const navigate = useNavigate();
  const months = monthsIn(range);

  const movers = useMemo(
    () =>
      [...cars]
        .map((car) => ({ car, change: changeOver(car.priceHistory, months) }))
        .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
        .slice(0, MAX_MOVERS),
    [months],
  );

  return (
    <section aria-labelledby="movers-heading">
      <div className="mb-3 flex items-baseline justify-between">
        <SectionLabel id="movers-heading">MARKET MOVERS</SectionLabel>
        <p className="text-[11px] text-muted-foreground">
          Largest moves over {rangeLabel(range)}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 min-[1800px]:grid-cols-5 min-[2200px]:grid-cols-6">
        {movers.map(({ car, change }, i) => (
          <div
            key={car.id}
            role="link"
            tabIndex={0}
            onClick={() => navigate(`/car/${car.id}`)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                navigate(`/car/${car.id}`);
              }
            }}
            className={`group relative flex cursor-pointer flex-col ${moverVisibility[i]} rounded-xl border border-border bg-card p-5 transition-colors duration-150 hover:border-border-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring`}
          >
            <WatchStar
              carId={car.id}
              label={`${car.make} ${car.model}`}
              revealOnHover
              className="absolute right-3 top-3"
            />

            {/* Exactly two lines, always: "Mercedes-Benz W123 300D" wraps and
                its neighbours do not, and a row of cards whose prices sit at
                different heights looks broken. `leading-snug` is 1.375, so two
                lines is 2.75em — a min-height any smaller still lets the wrapped
                card grow past the others. */}
            <p className="mb-1 line-clamp-2 h-[2.75em] pr-7 text-[15px] leading-snug text-foreground">
              {car.make} {car.model}
            </p>
            <div className="flex items-baseline gap-2.5">
              <p className="text-2xl font-semibold tabular-nums text-foreground">
                {formatUsd(car.avgPrice)}
              </p>
              <DeltaBadge value={change} className="text-[13px]" />
            </div>
            {/* `mt-auto` keeps the range bars on one line across the row even if
                a card ends up taller than its neighbours. */}
            <RangeBar history={car.priceHistory} current={car.avgPrice} className="mt-auto pt-4" />
          </div>
        ))}
      </div>
    </section>
  );
};

export default MarketMovers;
