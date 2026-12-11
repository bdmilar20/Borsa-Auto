import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import Sparkline from "@/components/shared/Sparkline";
import DeltaBadge from "@/components/shared/DeltaBadge";
import CarIdentity from "@/components/dashboard/CarIdentity";
import WatchStar from "@/components/shared/WatchStar";
import { segmentOf } from "@/lib/carContext";
import { MIN_ENDPOINT_SALES, isChangeMeasurable, type MarketModel } from "@/lib/marketModel";
import { cn } from "@/lib/utils";
import { changeOver, formatCount, formatUsd, formatUsdCompact, toPercentChange, windowOf } from "@/lib/marketMetrics";
import { formatDay } from "@/lib/timeAxis";
import { THREE_YEARS } from "./screenerModel";

/**
 * Low-to-high of the last 12 months of monthly prices, with a tick where the
 * model trades now. Neutral on purpose: position within a range is not a change,
 * so green and red stay out of it.
 */
const RangeBar = ({ history }: { history: number[] }) => {
  const year = windowOf(history, 12);
  if (year.length < 2) return <span className="text-muted-foreground">—</span>;
  const low = Math.min(...year);
  const high = Math.max(...year);
  const now = year[year.length - 1];
  const pos = high > low ? ((now - low) / (high - low)) * 100 : 50;
  return (
    <div
      className="flex items-center justify-end gap-2 font-mono text-[11px] tabular-nums text-muted-foreground"
      title={`12-month range: ${formatUsd(low)} to ${formatUsd(high)}; now ${formatUsd(now)}`}
    >
      <span className="w-[42px] text-right">{formatUsdCompact(low)}</span>
      <span aria-hidden className="relative h-px w-[72px] bg-border-hover">
        <span
          className="absolute top-1/2 h-2.5 w-[3px] -translate-x-1/2 -translate-y-1/2 bg-foreground"
          style={{ left: `${pos}%` }}
        />
      </span>
      <span className="w-[42px] text-left">{formatUsdCompact(high)}</span>
    </div>
  );
};

/** The dash shown where a change rests on too few sales to quote. */
const Unquoted = () => (
  <span className="text-muted-foreground" title={`Fewer than ${MIN_ENDPOINT_SALES} sales at one end of this window`}>
    —
  </span>
);

interface ScreenerRowProps {
  car: MarketModel;
  /** Null when too few sales sit at either end of the window to quote a change. */
  change: number | null;
  /** Months in the selected range, for the trend sparkline. */
  months: number;
  /** The y-domain every row's sparkline shares, so the column reads across rows. */
  trendDomain: [number, number];
  selected: boolean;
  /** The compare tray is full and this row is not in it. */
  atCapacity: boolean;
  /** Something is selected for comparison, so every checkbox stays visible. */
  comparing: boolean;
  onToggleCompare: (id: string) => void;
  onOpen: (id: string) => void;
}

const ScreenerRow = ({ car, change, months, trendDomain, selected, atCapacity, comparing, onToggleCompare, onOpen }: ScreenerRowProps) => {
  const label = `${car.make} ${car.model}`;
  return (
    // A real row with a real link in it: `role="link"` on the <tr> took
    // the row out of the table for screen readers and nested the
    // compare and track buttons inside a link. The row click stays
    // as a mouse shortcut; the name link is the keyboard path.
    <tr
      onClick={() => onOpen(car.id)}
      className={cn(
        "group h-[var(--dash-row)] cursor-pointer border-b border-border transition-colors duration-150 last:border-0",
        "hover:bg-surface-hover focus-within:bg-surface-hover",
        selected && "bg-surface",
      )}
    >
      <td className="hidden pl-3 pr-0 sm:table-cell">
        <button
          type="button"
          role="checkbox"
          aria-checked={selected}
          aria-label={`Compare ${label}`}
          disabled={atCapacity}
          onClick={(event) => {
            event.stopPropagation();
            onToggleCompare(car.id);
          }}
          className={cn(
            "flex h-4 w-4 items-center justify-center rounded-[3px] border transition-all duration-150",
            "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            selected
              ? "border-foreground bg-foreground"
              : "border-muted-foreground hover:border-foreground",
            // Hidden until the row is hovered, unless something is
            // already selected — mid-comparison the checkboxes are
            // the interface and hiding them would be hostile.
            !selected &&
              !comparing &&
              "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
            atCapacity && "cursor-not-allowed opacity-25",
          )}
        >
          {selected && <Check className="h-3 w-3 text-background" strokeWidth={3} />}
        </button>
      </td>
      <td className="px-0">
        <WatchStar carId={car.id} label={label} revealOnHover />
      </td>
      <td className="w-full max-w-0 py-1.5 pl-2 pr-2 sm:pr-4 xl:w-[26%]">
        <Link
          to={`/car/${car.id}`}
          onClick={(event) => event.stopPropagation()}
          className="block min-w-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <CarIdentity car={car} />
        </Link>
      </td>
      <td className="hidden whitespace-nowrap px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground xl:table-cell">
        {segmentOf(car)}
      </td>
      {/* Figures right-align so their digits line up column-wise —
          left-aligned prices of different lengths cannot be scanned. */}
      <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono text-[13px] font-medium tabular-nums text-foreground sm:px-4">
        {formatUsd(car.avgPrice)}
      </td>
      <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono text-[13px] tabular-nums sm:px-4">
        {change === null ? <Unquoted /> : <DeltaBadge value={change} />}
      </td>
      <td className="hidden whitespace-nowrap px-4 py-1.5 text-right font-mono text-[13px] tabular-nums lg:table-cell">
        {car.priceHistory.length > THREE_YEARS && isChangeMeasurable(car, THREE_YEARS) ? (
          <DeltaBadge value={changeOver(car.priceHistory, THREE_YEARS)} showArrow={false} />
        ) : (
          <Unquoted />
        )}
      </td>
      <td className="hidden px-4 py-1.5 text-right font-mono text-[13px] tabular-nums text-muted-foreground md:table-cell">
        {formatCount(car.auctionVolume)}
      </td>
      <td className="hidden px-4 py-1.5 xl:table-cell">
        <RangeBar history={car.priceHistory} />
      </td>
      <td className="hidden whitespace-nowrap px-4 py-1.5 text-right font-mono text-[12px] tabular-nums text-muted-foreground min-[1440px]:table-cell">
        {formatDay(car.lastSaleDate)}
      </td>
      <td className="hidden py-1.5 pl-4 pr-4 sm:table-cell">
        <div className="flex justify-end">
          <Sparkline
            data={toPercentChange(windowOf(car.priceHistory, months))}
            positive={change === null ? null : change >= 0}
            width={72}
            height={24}
            domain={trendDomain}
          />
        </div>
      </td>
    </tr>
  );
};

export default ScreenerRow;
