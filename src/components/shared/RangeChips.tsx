import { RANGES, RangeKey, rangeLabel } from "@/lib/marketMetrics";
import { cn } from "@/lib/utils";

interface RangeChipsProps {
  value: RangeKey;
  onChange: (next: RangeKey) => void;
  options?: RangeKey[];
  disabledKeys?: RangeKey[];
  label?: string;
  className?: string;
}

const RangeChips = ({
  value,
  onChange,
  options,
  disabledKeys,
  label = "Time range",
  className,
}: RangeChipsProps) => {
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
