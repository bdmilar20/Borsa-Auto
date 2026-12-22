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
      {prefix}
      {formatPct(value)}
    </span>
  );
};

export default DeltaBadge;
