import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Panel from "@/components/dashboard/Panel";
import { usePanelFrame } from "@/components/dashboard/panelFrame";
import PanelMessage from "@/components/shared/PanelMessage";
import { useMarketModels } from "@/lib/auctionsQueries";
import { HeatCell, HeatGroup, buildHeatCells, colourCap } from "@/lib/dashboardHeat";
import { RangeKey, formatPct, monthsIn, rangeLabel } from "@/lib/marketMetrics";
import { usePersistentState } from "@/lib/usePersistentState";
import { squarify } from "@/lib/treemap";
import { cn } from "@/lib/utils";

const GROUPS: { key: HeatGroup; label: string; note: string }[] = [
  { key: "make", label: "Make", note: "The 28 most-traded makes" },
  { key: "segment", label: "Segment", note: "Cars grouped by segment" },
  { key: "era", label: "Era", note: "Cars grouped by the decade of their production run" },
];

/**
 * Opacity of the up/down token over the page surface, one value per step of
 * |change| / cap. Four steps, capped at 50%: large tiles stay legible and the
 * map reads as a quiet field with a few louder cells, not a wall of solid colour.
 */
const STEPS = [0.14, 0.26, 0.38, 0.5] as const;

/** Content tiers by tile size: a name and figures, a short label and change, or colour alone. */
const FULL = { w: 120, h: 58 };
const SHORT = { w: 54, h: 34 };

/**
 * Live size of an element, so the treemap lays out against real pixels. Returns a
 * callback ref (not a ref object) because the box only mounts once data arrives.
 */
function useSize<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return [setEl, size] as const;
}

/**
 * Market heat map: a squarified treemap where area is trailing-12-month sales and
 * colour is the volume-weighted price change over the dashboard's window.
 *
 * Colour is the only thing green and red encode here, and only direction and
 * size of change; intensity is scaled to the 90th percentile of |change| on
 * screen so one runaway cell does not flatten the rest. Group by make, segment
 * or era; make tiles open the brand page.
 */
const DashboardHeatMap = ({ range, className }: { range: RangeKey; className?: string }) => {
  const navigate = useNavigate();
  const months = monthsIn(range);
  const [group, setGroup] = usePersistentState<HeatGroup>("borsa.heatmap.group", "make");
  const { data: models = [], isLoading, isError } = useMarketModels();
  const [boxRef, size] = useSize<HTMLDivElement>();
  const frame = usePanelFrame();

  const cells = useMemo(() => buildHeatCells(models, months, group), [models, months, group]);
  const cap = colourCap(cells);
  const totalVolume = cells.reduce((s, c) => s + c.volume, 0) || 1;
  const tiles = useMemo(() => squarify(cells.map((c) => ({ ...c, value: c.volume })), size.w, size.h), [cells, size]);

  const tint = (change: number) => {
    const step = Math.min(STEPS.length - 1, Math.floor((Math.abs(change) / cap) * STEPS.length));
    return `hsl(var(--${change >= 0 ? "up" : "down"}) / ${STEPS[step]})`;
  };

  const activeGroup = GROUPS.find((g) => g.key === group) ?? GROUPS[0];

  const swatch = (dir: "up" | "down", step: number) => (
    <span key={`${dir}${step}`} className="h-2 w-4" style={{ backgroundColor: `hsl(var(--${dir}) / ${STEPS[step]})` }} />
  );
  const legend = (
    <span className="flex items-center gap-1.5" aria-label="Colour scale: price change, from decline to rise">
      <span>{formatPct(-cap)}</span>
      <span aria-hidden className="flex items-center gap-px">
        {[3, 2, 1, 0].map((i) => swatch("down", i))}
        <span className="mx-0.5 h-2 w-px bg-border-hover" />
        {[0, 1, 2, 3].map((i) => swatch("up", i))}
      </span>
      <span>{formatPct(cap)}</span>
    </span>
  );

  const toggle = (
    <div role="group" aria-label="Group the heat map by" className="flex items-center gap-0.5">
      {GROUPS.map((g) => (
        <button
          key={g.key}
          type="button"
          aria-pressed={group === g.key}
          onClick={() => setGroup(g.key)}
          className={cn(
            "px-2 py-0.5 font-mono text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            group === g.key ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {g.label}
        </button>
      ))}
    </div>
  );

  const tileLabel = (cell: HeatCell) =>
    `${cell.label}, ${formatPct(cell.change)} over ${rangeLabel(range)}, ${cell.volume} sales in 12 months`;

  return (
    <Panel id="heatmap-heading" title="MARKET HEAT MAP" meta={legend} actions={toggle} className={className} bodyClassName="flex flex-col">
      {isLoading ? (
        <PanelMessage busy className="m-4 border-0">
          Loading market data…
        </PanelMessage>
      ) : isError ? (
        <PanelMessage className="m-4 border-0">Market data is unavailable right now.</PanelMessage>
      ) : cells.length === 0 ? (
        <PanelMessage className="m-4 border-0">No sales recorded in the last 12 months yet.</PanelMessage>
      ) : (
        <div ref={boxRef} className={cn(
            "relative w-full flex-1 bg-background",
            frame === "grid" ? "min-h-[160px]" : "min-h-[440px] md:min-h-[540px]",
          )}>
          {tiles.map((tile) => {
            const full = tile.w >= FULL.w && tile.h >= FULL.h;
            const short = !full && tile.w >= SHORT.w && tile.h >= SHORT.h;
            const style = {
              // Half a pixel off every edge leaves a 1px background-coloured gap between tiles.
              left: tile.x + 0.5,
              top: tile.y + 0.5,
              width: Math.max(0, tile.w - 1),
              height: Math.max(0, tile.h - 1),
              backgroundColor: tint(tile.change),
            };
            const body = (
              <>
                {full && (
                  <>
                    <span className="block truncate text-[13px] font-medium leading-tight text-foreground">
                      {tile.label}
                    </span>
                    <span className="mt-0.5 block font-mono text-[13px] tabular-nums leading-tight text-foreground/90">
                      {formatPct(tile.change)}
                      <span className="sr-only"> over {rangeLabel(range)}</span>
                    </span>
                    <span className="mt-0.5 block truncate font-mono text-[10.5px] tabular-nums leading-tight text-foreground/80">
                      {tile.volume} sales · {Math.round((tile.volume / totalVolume) * 100)}%
                    </span>
                  </>
                )}
                {short && (
                  <>
                    <span className="block truncate text-[11px] font-medium leading-tight text-foreground">{tile.label}</span>
                    <span className="block font-mono text-[10.5px] tabular-nums leading-tight text-foreground/80">
                      {formatPct(tile.change)}
                      <span className="sr-only"> over {rangeLabel(range)}, {tile.volume} sales in 12 months</span>
                    </span>
                  </>
                )}
              </>
            );
            const base = "absolute flex flex-col justify-start overflow-hidden p-2 text-left";
            return group === "make" ? (
              <button
                key={tile.id}
                type="button"
                title={tileLabel(tile)}
                // Tiles with text are named by it (WCAG 2.5.3); a tile too small
                // for any text falls back to the full label.
                aria-label={full || short ? undefined : tileLabel(tile)}
                onClick={() => navigate(`/brand/${encodeURIComponent(tile.id)}`)}
                className={cn(base, "transition-[filter] duration-150 hover:brightness-125 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring")}
                style={style}
              >
                {body}
              </button>
            ) : (
              <div key={tile.id} role="img" title={tileLabel(tile)} aria-label={tileLabel(tile)} className={base} style={style}>
                {body}
              </div>
            );
          })}
        </div>
      )}
      <p className="border-t border-border px-[var(--dash-pad)] py-2 font-mono text-[10.5px] leading-relaxed text-muted-foreground">
        {activeGroup.note}. Area is sales in the last 12 months; colour is the volume-weighted price change over{" "}
        {rangeLabel(range)}, in four steps up to the 90th percentile.
      </p>
    </Panel>
  );
};

export default DashboardHeatMap;
