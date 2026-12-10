import { RANGES, RangeKey, rangeLabel } from "@/lib/marketMetrics";
import { cn } from "@/lib/utils";

interface RangeChipsProps {
  value: RangeKey;
  onChange: (next: RangeKey) => void;
  /** Restrict the offered windows — a 24-month history has no 5Y to show. */
  options?: RangeKey[];
  /** Windows that stay visible but cannot be chosen, e.g. longer than the history. */
  disabledKeys?: RangeKey[];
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
  disabledKeys,
  label = "Time range",
  className,
}: RangeChipsProps) => {
  // Follow the caller's order when `options` is given, not the table's.
  const shown = options
    ? options.flatMap((key) => RANGES.filter((r) => r.key === key))
    : RANGES;

  return (
    <div role="group" aria-label={label} className={cn("flex items-center gap-0.5", className)}>
      {shown.map((range) => {
        const active = range.key === value;
        const disabled = disabledKeys?.includes(range.key) ?? false;
        return (
          <button
            key={range.key}
            type="button"
            onClick={() => onChange(range.key)}
            aria-pressed={active}
            disabled={disabled}
            // Starts with the visible "3M" so speech input ("click 3M") and the
            // spoken name agree (WCAG 2.5.3), then spells it out.
            aria-label={`${range.key}, ${rangeLabel(range.key)}`}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs tabular-nums transition-colors duration-150 max-md:min-h-10 max-md:px-2",
              "disabled:pointer-events-none disabled:opacity-30",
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
