import { RankedSeriesTooltip } from "@/components/shared/ChartTooltip";
import { formatMonthLong, formatMonthYear } from "@/lib/timeAxis";
import type { PlotRect } from "./ChartBody";
import type { ChartLayout } from "./layout";
import type { ValueFormat } from "./types";

const HAIRLINE = "hsl(var(--muted-foreground) / 0.5)";

const PILL =
  "pointer-events-none absolute z-10 whitespace-nowrap rounded border border-border bg-popover px-1.5 py-0.5 font-mono text-[11px] leading-4 tabular-nums text-foreground";

/** One series' value at the hovered month, for the multi-series tooltip. */
export interface CrosshairRow {
  dataKey: string;
  name: string;
  value: number;
  color: string;
  dash?: string;
}

interface ChartCrosshairProps {
  plot: PlotRect;
  layout: ChartLayout;
  /** Hovered month and its x position. */
  active: { t: number; x: number };
  py: (v: number) => number;
  format: ValueFormat;
  /** Single series: its value at the hovered month and its line colour. */
  single?: { value: number; stroke: string };
  /** Several series: each one's value at the hovered month. */
  multiRows: CrosshairRow[];
}

/**
 * The hover layer: a vertical hairline with a date pill on the x axis, and
 * either a horizontal hairline and value pill (one series) or a ranked
 * tooltip of every series (several).
 */
const ChartCrosshair = ({ plot, layout, active, py, format, single, multiRows }: ChartCrosshairProps) => (
  <>
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
      <line
        x1={Math.round(active.x) + 0.5}
        x2={Math.round(active.x) + 0.5}
        y1={plot.y}
        y2={plot.y + plot.height}
        stroke={HAIRLINE}
        strokeDasharray="3 3"
      />
      {single && (
        <>
          <line
            x1={plot.x}
            x2={plot.x + plot.width}
            y1={Math.round(py(single.value)) + 0.5}
            y2={Math.round(py(single.value)) + 0.5}
            stroke={HAIRLINE}
            strokeDasharray="3 3"
          />
          <circle
            cx={active.x}
            cy={py(single.value)}
            r={3.5}
            fill={single.stroke}
            stroke="hsl(var(--background))"
            strokeWidth={2}
          />
        </>
      )}
      {multiRows.map((r) => (
        <circle
          key={r.dataKey}
          cx={active.x}
          cy={py(r.value)}
          r={3.5}
          fill={r.color}
          stroke="hsl(var(--background))"
          strokeWidth={2}
        />
      ))}
    </svg>

    <div
      className={PILL}
      style={{
        top: plot.y + plot.height + 6,
        left: Math.min(Math.max(active.x, 28), plot.x + plot.width + layout.yAxisWidth - 28),
        transform: "translateX(-50%)",
        height: layout.xAxisHeight - 8,
      }}
    >
      {formatMonthYear(active.t)}
    </div>

    {single && (
      <div
        className={PILL}
        style={{
          top: py(single.value) - 10,
          left: plot.x + plot.width + 4,
          minWidth: layout.yAxisWidth - 8,
        }}
      >
        {format.value(single.value)}
      </div>
    )}

    {multiRows.length > 0 && (
      <div
        className="pointer-events-none absolute z-10 min-w-[180px] max-w-[260px]"
        style={{
          top: plot.y + 8,
          left: active.x,
          transform: active.x > plot.x + plot.width / 2 ? "translateX(calc(-100% - 14px))" : "translateX(14px)",
        }}
      >
        <RankedSeriesTooltip label={formatMonthLong(active.t)} rows={multiRows} format={format.value} />
      </div>
    )}
  </>
);

export default ChartCrosshair;
