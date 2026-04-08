import { cn } from "@/lib/utils";

interface DeltaBadgeProps {
  value: number;
  prefix?: string;
  className?: string;
  showArrow?: boolean;
}

const DeltaBadge = ({ value, prefix = "", className, showArrow = true }: DeltaBadgeProps) => {
  const isPositive = value >= 0;
  const arrow = showArrow ? (isPositive ? "↑" : "↓") : "";

  return (
    <span className={cn(
      "tabular-nums",
      isPositive ? "text-up" : "text-down",
      className
    )}>
      {arrow} {prefix}{isPositive ? "+" : ""}{value.toFixed(1)}%
    </span>
  );
};

export default DeltaBadge;
