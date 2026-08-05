import { RANGES, RangeKey, rangeLabel } from "@/lib/marketMetrics";
import { cn } from "@/lib/utils";

interface RangeChipsProps {
  value: RangeKey;
  onChange: (next: RangeKey) => void;
  /** Restrict the offered windows — a 24-month history has no 5Y to show. */
  options?: RangeKey[];
  /** Describes what the chips control, for screen readers. */
  label?: string;
  className?: string;
}

/**
 * The time window selector.
 *
 * Deliberately quiet: the active chip is a soft grey fill rather than the
 * inverted white pill this app used before. At four or five chips a row of
 * white blocks pulls more attention than the prices they modify, and the
 * prices are the point.
 */
const RangeChips = ({
  value,
  onChange,
  options,
  label = "Time range",
  className,
}: RangeChipsProps) => {
  const shown = options ? RANGES.filter((r) => options.includes(r.key)) : RANGES;

  return (
    <div role="group" aria-label={label} className={cn("flex items-center gap-0.5", className)}>
      {shown.map((range) => {
        const active = range.key === value;
        return (
          <button
            key={range.key}
            type="button"
            onClick={() => onChange(range.key)}
            aria-pressed={active}
            aria-label={rangeLabel(range.key)}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs tabular-nums transition-colors duration-150",
              "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
              active
                ? "bg-secondary text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {range.key}
          </button>
        );
      })}
    </div>
  );
};

export default RangeChips;
