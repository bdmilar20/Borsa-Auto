import DeltaBadge from "@/components/shared/DeltaBadge";
import { MIN_ENDPOINT_SALES } from "@/lib/marketModel";
import { cn } from "@/lib/utils";

const QuotedDelta = ({
  value,
  className,
  showArrow,
}: {
  value: number | null;
  className?: string;
  showArrow?: boolean;
}) =>
  value === null ? (
    <span
      className={cn("whitespace-nowrap text-muted-foreground", className)}
      title={`Fewer than ${MIN_ENDPOINT_SALES} sales at one end of this window`}
    >
      —
    </span>
  ) : (
    <DeltaBadge value={value} className={className} showArrow={showArrow} />
  );

export default QuotedDelta;
