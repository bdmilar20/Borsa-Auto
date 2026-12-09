import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import SectionLabel from "@/components/shared/SectionLabel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import PanelMessage from "@/components/shared/PanelMessage";
import { useCollectorIndex } from "@/lib/auctionsQueries";
import { BASE_LABEL, INDEX_NAME, INDEX_PARAMS } from "@/lib/collectorIndex";
import { hoveredIndex } from "@/lib/chartHover";
import { RangeKey, changeOver, monthsIn, rangeLabel, windowOf } from "@/lib/marketMetrics";

/**
 * The dashboard's hero: the Borsa Collector Car Index over the selected window.
 *
 * The level and every change figure come from the same `levels` array the
 * chart draws, through `changeOver` / `windowOf`, so the number above the chart
 * is always the distance between its first and last points.
 */
const HeadlineIndex = ({ range }: { range: RangeKey }) => {
  const months = monthsIn(range);
  const { data: index, isLoading, isError } = useCollectorIndex();
  const [hover, setHover] = useState<number | null>(null);

  const points = useMemo(() => (index ? windowOf(index.points, months) : []), [index, months]);

  if (isLoading || isError || !index || points.length < 2) {
    return (
      <section aria-labelledby="headline-index-heading" className="mb-10">
        <SectionLabel id="headline-index-heading" className="mb-3">
          {INDEX_NAME.toUpperCase()}
        </SectionLabel>
        <PanelMessage busy={isLoading} className="flex h-[240px] items-center justify-center">
          {isLoading
            ? "Loading the index…"
            : isError
              ? "The index is unavailable right now."
              : "The index needs at least two months of data."}
        </PanelMessage>
      </section>
    );
  }

  const active = hover != null && points[hover] ? points[hover] : null;
  const shown = active ?? points[points.length - 1];
  const change = active
    ? ((active.level - points[0].level) / points[0].level) * 100
    : changeOver(index.levels, months);
  const color = change >= 0 ? "hsl(var(--up))" : "hsl(var(--down))";
  const latest = index.latest;

  return (
    <section aria-labelledby="headline-index-heading" className="mb-10">
      <div className="mb-2 flex items-start justify-between gap-6">
        <div>
          <SectionLabel id="headline-index-heading">{INDEX_NAME.toUpperCase()}</SectionLabel>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Bring a Trailer sold results · {INDEX_PARAMS.baseLevel} = {BASE_LABEL} ·{" "}
            <Link to="/methodology" className="underline-offset-2 hover:text-foreground hover:underline">
              Methodology
            </Link>
          </p>
        </div>
        <div className="text-right">
          <p className="hero-number-lg tabular-nums" data-testid="headline-index-level">
            {shown.level.toFixed(2)}
          </p>
          <div className="flex items-baseline justify-end gap-2">
            <DeltaBadge value={change} className="text-base" />
            <span className="text-xs text-muted-foreground">
              {active ? `${active.label}${active.provisional ? " (provisional)" : ""}` : `over ${rangeLabel(range)}`}
            </span>
          </div>
        </div>
      </div>

      <div className="h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={points}
            margin={{ top: 16, right: 4, bottom: 0, left: 0 }}
            onMouseMove={(state) => setHover(hoveredIndex(state))}
            onMouseLeave={() => setHover(null)}
          >
            <defs>
              <linearGradient id="headlineIndexGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.12} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="label" hide />
            <YAxis hide domain={["dataMin", "dataMax"]} padding={{ top: 8, bottom: 8 }} />
            <Tooltip
              content={() => null}
              cursor={{ stroke: "hsl(var(--border-hover))", strokeDasharray: "3 3" }}
              isAnimationActive={false}
            />
            <Area
              type="linear"
              dataKey="level"
              stroke={color}
              strokeWidth={2}
              fill="url(#headlineIndexGrad)"
              dot={false}
              activeDot={{ r: 3.5, fill: color, stroke: "hsl(var(--background))", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
        <span>{points[0].label}</span>
        <span>
          {latest.label}: {latest.constituents} models priced from{" "}
          {latest.windowSales.toLocaleString("en-US")} sales
          {latest.provisional && " · provisional, month in progress"}
        </span>
      </div>
    </section>
  );
};

export default HeadlineIndex;
