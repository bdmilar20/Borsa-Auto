import { cn } from "@/lib/utils";
import { formatPct } from "@/lib/marketMetrics";

interface DeltaBadgeProps {
  value: number;
  prefix?: string;
  className?: string;
  showArrow?: boolean;
}

const DeltaBadge = ({ value, prefix = "", className, showArrow = true }: DeltaBadgeProps) => {
  const isPositive = value >= 0;

  return (
    <span
      className={cn("whitespace-nowrap tabular-nums", isPositive ? "text-up" : "text-down", className)}
    >
      {showArrow && <span aria-hidden>{isPositive ? "↑" : "↓"} </span>}
      {/* Shared formatter so a decline reads "−6.4%" with the same minus sign
          here, in the heat map and on the charts. Mixing U+2212 and a hyphen
          across one page is the sort of thing that reads as sloppy without
          anyone being able to say why. */}
      {prefix}
      {formatPct(value)}
    </span>
  );
};

export default DeltaBadge;
