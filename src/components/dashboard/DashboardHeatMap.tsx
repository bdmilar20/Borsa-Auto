import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import SectionLabel from "@/components/shared/SectionLabel";
import PanelMessage from "@/components/shared/PanelMessage";
import { useMarketModels } from "@/lib/auctionsQueries";
import { RangeKey, changeOver, formatPct, monthsIn, rangeLabel } from "@/lib/marketMetrics";

const TILES_PER_ROW = 4;
const GRID_HEIGHT = 460;
const MIN_ROW_HEIGHT = 88;
const MIN_TILE_WIDTH = 92;
/** The full dataset has well over a hundred makes; past this the tiles are unreadable slivers. */
const MAX_MAKES = 16;

interface MakeCell {
  make: string;
  volume: number;
  change: number;
  models: number;
}

/**
 * Split into rows of roughly equal length rather than filling rows of four and
 * leaving a stub. Fourteen makes become 4/4/3/3, not 4/4/4/2 — a two-tile final
 * row would render two enormous boxes for the market's smallest marques.
 */
function chunkEvenly<T>(items: T[], perRow: number): T[][] {
  if (items.length === 0) return [];
  const rowCount = Math.ceil(items.length / perRow);
  const base = Math.floor(items.length / rowCount);
  const extra = items.length % rowCount;
  const rows: T[][] = [];
  let cursor = 0;
  for (let r = 0; r < rowCount; r++) {
    const size = base + (r < extra ? 1 : 0);
    rows.push(items.slice(cursor, cursor + size));
    cursor += size;
  }
  return rows;
}

/**
 * Market heat by marque.
 *
 * Two things changed here. The data is aggregated from the model list instead of a
 * parallel hand-written table that disagreed with the screener, so the map now
 * answers to the page's time range. And colour is continuous rather than
 * four buckets — the old scale put everything above +15% in one shade, which
 * rendered a +38% marque and a +14% marque identically and turned the whole
 * panel into a flat wall of green.
 */
const DashboardHeatMap = ({ range }: { range: RangeKey }) => {
  const navigate = useNavigate();
  const months = monthsIn(range);
  const { data: models = [], isLoading, isError } = useMarketModels();

  const cells = useMemo<MakeCell[]>(() => {
    const byMake = new Map<string, { volume: number; weighted: number; models: number }>();
    models.forEach((car) => {
      const entry = byMake.get(car.make) ?? { volume: 0, weighted: 0, models: 0 };
      const change = changeOver(car.priceHistory, months);
      entry.volume += car.auctionVolume;
      // Volume-weighted: a marque's headline number should follow the models
      // that actually trade, not average a 156-sale model with an 18-sale one.
      entry.weighted += change * car.auctionVolume;
      entry.models += 1;
      byMake.set(car.make, entry);
    });
    return [...byMake.entries()]
      .map(([make, e]) => ({
        make,
        volume: e.volume,
        change: e.volume > 0 ? e.weighted / e.volume : 0,
        models: e.models,
      }))
      .filter((cell) => cell.volume > 0)
      .sort((a, b) => b.volume - a.volume)
      .slice(0, MAX_MAKES);
  }, [models, months]);

  const maxAbs = Math.max(...cells.map((c) => Math.abs(c.change)), 1);
  const rows = chunkEvenly(cells, TILES_PER_ROW);
  const totalVolume = cells.reduce((sum, c) => sum + c.volume, 0) || 1;

  // Intensity tracks magnitude against the strongest move on screen, so the
  // scale re-normalises with the time range instead of clipping.
  const tint = (change: number) => {
    const t = Math.min(1, Math.abs(change) / maxAbs);
    return `hsl(var(--${change >= 0 ? "up" : "down"}) / ${(0.07 + t * 0.6).toFixed(3)})`;
  };

  return (
    <section aria-labelledby="heatmap-heading" className="mt-10">
      <div className="mb-4 flex items-end justify-between gap-6">
        <SectionLabel id="heatmap-heading">MARKET HEAT MAP</SectionLabel>

        {/* Legend. A continuous scale is unreadable without one. */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] tabular-nums text-muted-foreground">
            {formatPct(-maxAbs)}
          </span>
          <span
            aria-hidden
            className="h-1.5 w-28 rounded-full"
            style={{
              backgroundImage:
                "linear-gradient(to right, hsl(var(--down) / 0.67), hsl(var(--down) / 0.07), hsl(var(--up) / 0.07), hsl(var(--up) / 0.67))",
            }}
          />
          <span className="text-[10px] tabular-nums text-muted-foreground">
            {formatPct(maxAbs)}
          </span>
        </div>
      </div>

      {isLoading ? (
        <PanelMessage busy>Loading market data…</PanelMessage>
      ) : isError ? (
        <PanelMessage>Market data is unavailable right now.</PanelMessage>
      ) : cells.length === 0 ? (
        <PanelMessage>No sales recorded in the last 12 months yet.</PanelMessage>
      ) : (
        <div className="flex flex-col gap-1.5" style={{ height: GRID_HEIGHT }}>
          {rows.map((row, rowIndex) => {
            const rowVolume = row.reduce((sum, c) => sum + c.volume, 0);
            return (
              <div
                key={rowIndex}
                className="flex gap-1.5"
                style={{
                  // Row height carries the marque group's share of total volume;
                  // tile width carries each marque's share within the row. Together
                  // that is area ≈ volume, without the ragged holes a span-based
                  // grid leaves behind.
                  flexGrow: rowVolume,
                  flexBasis: 0,
                  minHeight: MIN_ROW_HEIGHT,
                }}
              >
                {row.map((cell) => (
                  <button
                    key={cell.make}
                    type="button"
                    onClick={() => navigate(`/brand/${encodeURIComponent(cell.make)}`)}
                    aria-label={`${cell.make}, ${formatPct(cell.change)} over ${rangeLabel(range)}, ${cell.volume} auctions tracked`}
                    className="group relative flex flex-col justify-end overflow-hidden rounded-lg p-3 text-left transition-[transform,box-shadow] duration-150 hover:z-10 hover:shadow-lg hover:shadow-black/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    style={{
                      backgroundColor: tint(cell.change),
                      flexGrow: cell.volume,
                      flexBasis: 0,
                      minWidth: MIN_TILE_WIDTH,
                    }}
                  >
                    {/* A hairline that only appears on hover — a border on every
                        tile would fight the colour scale it sits inside. */}
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-inset ring-foreground/0 transition-colors duration-150 group-hover:ring-foreground/25"
                    />
                    <p className="truncate text-sm font-medium text-foreground">{cell.make}</p>
                    <p className="tabular-nums text-xs text-foreground/75">{formatPct(cell.change)}</p>
                    <p className="truncate text-[11px] tabular-nums text-foreground/45">
                      {cell.volume} sales · {Math.round((cell.volume / totalVolume) * 100)}%
                    </p>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-3 text-[11px] text-muted-foreground/60">
        The {MAX_MAKES} most-traded marques by sales in the last 12 months. Area is
        each marque's share of that volume; colour is the volume-weighted price
        change over {rangeLabel(range)}.
      </p>
    </section>
  );
};

export default DashboardHeatMap;
