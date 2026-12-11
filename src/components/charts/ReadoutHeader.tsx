import DeltaBadge from "@/components/shared/DeltaBadge";
import { formatCount } from "@/lib/marketMetrics";
import { formatDay } from "@/lib/timeAxis";
import { cn } from "@/lib/utils";
import type { ChartReadout, ValueFormat } from "./types";

interface ReadoutHeaderProps {
  readout: ChartReadout;
  format: ValueFormat;
  compact: boolean;
  /** Noun for the volume count. */
  volumeLabel: string;
}

/** The chart's default header: value and change on the left, date, sale or volume on the right. */
const ReadoutHeader = ({ readout: r, format, compact, volumeLabel }: ReadoutHeaderProps) => (
  <div className={cn("flex items-end justify-between gap-4", compact ? "min-h-[28px]" : "min-h-[44px]")}>
    <div className="flex items-baseline gap-3">
      {r.value != null && (
        <span
          className={cn(
            "font-mono leading-none tracking-[-0.03em] tabular-nums text-foreground",
            compact ? "text-lg" : "text-[28px]",
          )}
        >
          {format.value(r.value)}
        </span>
      )}
      {r.change != null && <DeltaBadge value={r.change} className="font-mono text-sm" />}
    </div>
    <span className="text-right font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground tabular-nums">
      {r.marker && (
        <span className="mr-3 normal-case tracking-normal text-foreground">
          {r.marker.variant === "bid" ? "Bid to" : "Sold"} {format.value(r.marker.v)} · {formatDay(r.marker.t)}
          {r.marker.label ? ` · ${r.marker.label}` : ""}
        </span>
      )}
      {r.volume != null && (
        <span className="mr-3 normal-case tracking-normal">
          {formatCount(r.volume)} {volumeLabel}
        </span>
      )}
      {r.date}
    </span>
  </div>
);

export default ReadoutHeader;
