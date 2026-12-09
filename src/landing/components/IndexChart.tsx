import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { BASE_LABEL, INDEX_NAME, type CollectorIndex } from "@/lib/collectorIndex";
import { changeOver, formatPct, windowOf } from "@/lib/marketMetrics";

/* The headline index drawn as a stock chart: right-hand value axis, a real time
   axis with year labels, a dashed baseline at the window's first value, and a
   crosshair with date and value pills. Used by the landing hero and the
   methodology page. Self-contained on purpose (no app chart imports) so the
   marketing bundle stays small. Line colour follows the window: up if it ends at
   or above where it began, down otherwise. Green/red mean only that. */

const RANGE_OPTIONS = [
  { key: "1Y", months: 12 },
  { key: "3Y", months: 36 },
  { key: "All", months: Infinity },
] as const;
type RangeKey = (typeof RANGE_OPTIONS)[number]["key"];

const MARGIN = { top: 12, right: 52, bottom: 26, left: 0 };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const yearOf = (iso: string) => Number(iso.slice(0, 4));
const monthOf = (iso: string) => Number(iso.slice(5, 7)); // 1-12

const niceTicks = (min: number, max: number, count: number) => {
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(Math.round(v * 100) / 100);
  return out;
};

const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
};

type Props = {
  index: CollectorIndex;
  /** Plot height in px. */
  height?: number;
  /** Large headline figure (hero) or compact (inline in documents). */
  size?: "lg" | "md";
};

const IndexChart = ({ index, height = 340, size = "lg" }: Props) => {
  const [range, setRange] = useState<RangeKey>("All");
  const [hover, setHover] = useState<number | null>(null);
  const { ref, width } = useWidth();

  const months = RANGE_OPTIONS.find((r) => r.key === range)!.months;
  const vis = useMemo(
    () => (Number.isFinite(months) ? windowOf(index.points, months) : index.points),
    [index.points, months],
  );
  const levels = useMemo(() => vis.map((p) => p.level), [vis]);

  const plotW = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotH = height - MARGIN.top - MARGIN.bottom;
  const n = vis.length;

  const geo = useMemo(() => {
    const lo = Math.min(...levels);
    const hi = Math.max(...levels);
    const pad = (hi - lo || 1) * 0.1;
    const min = lo - pad;
    const max = hi + pad;
    const x = (i: number) => MARGIN.left + (n > 1 ? (i / (n - 1)) * plotW : 0);
    const y = (v: number) => MARGIN.top + (1 - (v - min) / (max - min)) * plotH;
    return { min, max, x, y, yTicks: niceTicks(min, max, 4) };
  }, [levels, n, plotW, plotH]);

  const xTicks = useMemo(() => {
    if (n < 2 || plotW === 0) return [];
    const spanMonths = n - 1;
    const ticks: { i: number; label: string }[] = [];
    vis.forEach((p, i) => {
      const m = monthOf(p.month);
      if (spanMonths > 30) {
        if (m === 1) ticks.push({ i, label: String(yearOf(p.month)) });
      } else if (spanMonths > 8) {
        if ((m - 1) % 3 === 0) ticks.push({ i, label: m === 1 ? String(yearOf(p.month)) : MONTHS[m - 1] });
      } else {
        ticks.push({ i, label: `${MONTHS[m - 1]} ’${String(yearOf(p.month)).slice(2)}` });
      }
    });
    // Thin to a minimum label spacing so years never collide on a phone.
    const minGap = 52;
    const stride = Math.max(1, Math.ceil(minGap / Math.max(1, (plotW / spanMonths) * (ticks[1] ? ticks[1].i - ticks[0].i : 1))));
    return ticks.filter((_, k) => k % stride === 0);
  }, [vis, n, plotW]);

  const first = vis[0];
  const last = vis[n - 1];
  const rising = last.level >= first.level;
  const tone = rising ? "hsl(var(--up))" : "hsl(var(--down))";
  const shownIdx = hover ?? n - 1;
  const shown = vis[shownIdx];
  const shownChange = changeOver(levels.slice(0, shownIdx + 1), shownIdx);
  const changeClass = shownChange > 0 ? "text-up" : shownChange < 0 ? "text-down" : "text-muted-foreground";

  const solidEnd = last.provisional && n > 1 ? n - 1 : n;
  const line = vis
    .slice(0, solidEnd)
    .map((p, i) => `${i ? "L" : "M"}${geo.x(i).toFixed(1)},${geo.y(p.level).toFixed(1)}`)
    .join("");
  const dashed =
    solidEnd < n ? `M${geo.x(n - 2).toFixed(1)},${geo.y(vis[n - 2].level).toFixed(1)}L${geo.x(n - 1).toFixed(1)},${geo.y(last.level).toFixed(1)}` : "";
  const area = `${line}${dashed ? `L${geo.x(n - 1).toFixed(1)},${geo.y(last.level).toFixed(1)}` : ""}L${geo.x(n - 1).toFixed(1)},${MARGIN.top + plotH}L${geo.x(0).toFixed(1)},${MARGIN.top + plotH}Z`;

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - box.left - MARGIN.left;
    setHover(Math.min(n - 1, Math.max(0, Math.round((px / (plotW || 1)) * (n - 1)))));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") setHover(Math.max(0, shownIdx - 1));
    else if (e.key === "ArrowRight") setHover(Math.min(n - 1, shownIdx + 1));
    else if (e.key === "Escape") setHover(null);
    else return;
    e.preventDefault();
  };

  const bigClass = size === "lg" ? "text-5xl sm:text-6xl lg:text-7xl" : "text-4xl";
  const hx = geo.x(shownIdx);
  const hy = geo.y(shown.level);
  const pillW = 76;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <p className="section-label">{INDEX_NAME}</p>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1">
            <span
              data-testid="landing-index-level"
              className={`font-mono font-medium leading-none tracking-[-0.04em] tabular-nums text-foreground ${bigClass}`}
            >
              {shown.level.toFixed(2)}
            </span>
            <span className={`font-mono-num text-base ${changeClass}`}>
              {formatPct(shownChange)}
              <span className="ml-2 text-xs text-muted-foreground">
                {hover === null ? (range === "All" ? `since ${BASE_LABEL}` : `over ${range}`) : `from ${first.label}`}
              </span>
            </span>
          </div>
          <p className="mt-2 font-mono-num text-xs text-muted-foreground">
            {shown.label}
            {shown.provisional && " · provisional"}
            {" · "}
            {shown.constituents} models
          </p>
        </div>

        <div role="group" aria-label="Chart range" className="flex border border-border">
          {RANGE_OPTIONS.map((r) => (
            <button
              key={r.key}
              type="button"
              aria-pressed={range === r.key}
              onClick={() => {
                setRange(r.key);
                setHover(null);
              }}
              className={`label-mono px-3.5 py-2 transition-colors ${
                range === r.key ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {r.key}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={ref}
        className="relative mt-6 touch-pan-y select-none outline-none focus-visible:ring-1 focus-visible:ring-ring"
        style={{ height }}
        tabIndex={0}
        role="img"
        aria-label={`${INDEX_NAME}, monthly, ${first.label} to ${last.label}. Latest ${index.latest.level.toFixed(2)}. Use arrow keys to read values.`}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
      >
        {width > 0 && n > 1 && (
          <svg width={width} height={height} className="absolute inset-0 block" aria-hidden="true">
            <defs>
              <linearGradient id="index-chart-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={tone} stopOpacity="0.14" />
                <stop offset="100%" stopColor={tone} stopOpacity="0" />
              </linearGradient>
            </defs>

            <g shapeRendering="crispEdges">
              {geo.yTicks.map((v) => (
                <line key={v} x1={0} x2={MARGIN.left + plotW} y1={Math.round(geo.y(v)) + 0.5} y2={Math.round(geo.y(v)) + 0.5} stroke="hsl(var(--border))" />
              ))}
              {xTicks.map((t) => (
                <line key={t.i} x1={Math.round(geo.x(t.i)) + 0.5} x2={Math.round(geo.x(t.i)) + 0.5} y1={MARGIN.top + plotH} y2={MARGIN.top + plotH + 4} stroke="hsl(var(--border-hover))" />
              ))}
              <line x1={0} x2={MARGIN.left + plotW} y1={MARGIN.top + plotH + 0.5} y2={MARGIN.top + plotH + 0.5} stroke="hsl(var(--border-hover))" />
            </g>

            {geo.yTicks.map((v) => (
              <text key={v} x={MARGIN.left + plotW + 8} y={geo.y(v) + 4} className="fill-muted-foreground font-mono" fontSize="11">
                {v >= 100 ? Math.round(v) : v}
              </text>
            ))}
            {xTicks.map((t) => (
              <text
                key={t.i}
                x={geo.x(t.i)}
                y={height - 6}
                textAnchor={t.i === 0 ? "start" : "middle"}
                className="fill-muted-foreground font-mono"
                fontSize="11"
              >
                {t.label}
              </text>
            ))}

            <line
              x1={0}
              x2={MARGIN.left + plotW}
              y1={geo.y(first.level)}
              y2={geo.y(first.level)}
              stroke="hsl(var(--muted-foreground))"
              strokeOpacity="0.5"
              strokeDasharray="3 4"
            />
            <path d={area} fill="url(#index-chart-fill)" />
            <path d={line} fill="none" stroke={tone} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {dashed && <path d={dashed} fill="none" stroke={tone} strokeWidth="2" strokeDasharray="3 4" strokeLinecap="round" />}
            <circle cx={geo.x(n - 1)} cy={geo.y(last.level)} r="3.5" fill={tone} />

            {hover !== null && (
              <g>
                <line x1={hx} x2={hx} y1={MARGIN.top} y2={MARGIN.top + plotH} stroke="hsl(var(--muted-foreground))" strokeOpacity="0.7" />
                <line x1={0} x2={MARGIN.left + plotW} y1={hy} y2={hy} stroke="hsl(var(--muted-foreground))" strokeOpacity="0.7" />
                <circle cx={hx} cy={hy} r="4" fill="hsl(var(--background))" stroke={tone} strokeWidth="2" />
                <rect x={MARGIN.left + plotW + 2} y={hy - 10} width={MARGIN.right - 2} height="20" fill="hsl(var(--foreground))" />
                <text x={MARGIN.left + plotW + 2 + (MARGIN.right - 2) / 2} y={hy + 4} textAnchor="middle" className="fill-background font-mono" fontSize="11" fontWeight="600">
                  {shown.level.toFixed(1)}
                </text>
                <rect x={Math.min(Math.max(hx - pillW / 2, 0), MARGIN.left + plotW - pillW + MARGIN.right)} y={MARGIN.top + plotH + 3} width={pillW} height="20" fill="hsl(var(--foreground))" />
                <text
                  x={Math.min(Math.max(hx - pillW / 2, 0), MARGIN.left + plotW - pillW + MARGIN.right) + pillW / 2}
                  y={MARGIN.top + plotH + 17}
                  textAnchor="middle"
                  className="fill-background font-mono"
                  fontSize="11"
                  fontWeight="600"
                >
                  {shown.label}
                </text>
              </g>
            )}
          </svg>
        )}
      </div>
    </div>
  );
};

export default IndexChart;
