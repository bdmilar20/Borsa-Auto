import { ChartTooltipPayloadItem, ChartTooltipProps } from "@/lib/chartTooltip";
import { formatPct, formatUsd } from "@/lib/marketMetrics";

/**
 * One tooltip for every chart in the app.
 *
 * There used to be four near-identical copies, each hardcoding `#1A1A1E` — a
 * blue-tinted grey from the palette that was retired when the app went
 * monotone. Reading the surface from `--popover` means the next palette change
 * reaches the charts too.
 */

const surface =
  "rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg shadow-black/40";

/** Single-series tooltip: date over value. */
export const ValueTooltip = ({ active, payload, label }: ChartTooltipProps) => {
  if (!active || !payload?.length) return null;
  const value = payload[0]?.value;
  return (
    <div className={surface}>
      <p className="text-muted-foreground">{label}</p>
      <p className="mt-0.5 tabular-nums text-foreground">
        {typeof value === "number" ? formatUsd(value) : "—"}
      </p>
    </div>
  );
};

const MultiSeries = ({
  payload,
  label,
  format,
  sorted,
}: ChartTooltipProps & { format: (v: number) => string; sorted: boolean }) => {
  const rows = sorted ? [...(payload ?? [])].sort((a, b) => (b.value ?? 0) - (a.value ?? 0)) : payload ?? [];
  return (
    <div className={surface}>
      <p className="mb-1.5 text-muted-foreground">{label}</p>
      <div className="space-y-1">
        {rows.map((entry) => (
          <div key={String(entry.dataKey)} className="flex items-center gap-2.5">
            <svg aria-hidden width="12" height="2" className="shrink-0">
              <line
                x1="0"
                y1="1"
                x2="12"
                y2="1"
                stroke={entry.color}
                strokeWidth="2"
                strokeDasharray={entry.dash ? "3 2" : undefined}
              />
            </svg>
            <span className="text-foreground">{entry.name}</span>
            <span className="ml-auto tabular-nums text-foreground">
              {typeof entry.value === "number" ? format(entry.value) : "—"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

/** Multi-series tooltip in dollars: one row per line, colour-matched to its stroke. */
export const SeriesTooltip = ({ active, payload, label }: ChartTooltipProps) => {
  if (!active || !payload?.length) return null;
  return <MultiSeries payload={payload} label={label} format={formatUsd} sorted={false} />;
};

/**
 * Multi-series tooltip for rebased charts.
 *
 * Rows are ranked best-to-worst because on an indexed chart the only question
 * anyone is asking is which line is winning at this date.
 */
export const PercentSeriesTooltip = ({ active, payload, label }: ChartTooltipProps) => {
  if (!active || !payload?.length) return null;
  return <MultiSeries payload={payload} label={label} format={formatPct} sorted />;
};

/**
 * The StockChart's multi-series tooltip: rows are handed in directly (the chart
 * draws its own crosshair, so there is no Recharts payload) and ranked
 * best-to-worst.
 */
export const RankedSeriesTooltip = ({
  label,
  rows,
  format,
}: {
  label: string;
  rows: ChartTooltipPayloadItem[];
  format: (v: number) => string;
}) => <MultiSeries payload={rows} label={label} format={format} sorted />;
