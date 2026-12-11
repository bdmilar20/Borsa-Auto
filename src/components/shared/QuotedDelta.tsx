import DeltaBadge from "@/components/shared/DeltaBadge";
import { MIN_ENDPOINT_SALES } from "@/lib/marketModel";
import { cn } from "@/lib/utils";

/**
 * A model's change, or a muted dash when `quotedChange` refused to quote one
 * because an end of the window rests on too few sales. Use it wherever a
 * model's change is shown, so every surface makes the same call the movers list does.
 */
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
