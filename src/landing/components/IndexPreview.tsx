import { useMemo, useRef, useState, type PointerEvent } from "react";
import { useCollectorIndex } from "@/lib/auctionsQueries";
import { BASE_LABEL, INDEX_NAME, type CollectorIndex } from "@/lib/collectorIndex";
import { changeOver, formatPct } from "@/lib/marketMetrics";
import { METHODOLOGY_URL, SIGNUP_URL } from "../config";
import { revealClass, useReveal } from "../lib/useReveal";

/* The live headline index, read from the same view as the app's dashboard.
   It is the one real figure on the marketing site, so it is drawn plainly: a
   single neutral line, the base-100 rule, and a readout that follows the
   pointer. Green/red appear only on the change figures. */

const W = 1000;
const H = 300;
const PAD_Y = 16;

const deltaClass = (v: number) => (v > 0 ? "text-up" : v < 0 ? "text-down" : "text-muted-foreground");

const Chart = ({ index }: { index: CollectorIndex }) => {
  const { points, levels } = index;
  const [active, setActive] = useState<number | null>(null);
  const frame = useRef<HTMLDivElement>(null);

  const { path, area, y, x } = useMemo(() => {
    const min = Math.min(...levels, 100);
    const max = Math.max(...levels, 100);
    const span = max - min || 1;
    const x = (i: number) => (i / Math.max(1, levels.length - 1)) * W;
    const y = (v: number) => PAD_Y + (1 - (v - min) / span) * (H - PAD_Y * 2);
    const path = levels.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
    return { path, area: `${path}L${W},${H}L0,${H}Z`, y, x };
  }, [levels]);

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const box = frame.current?.getBoundingClientRect();
    if (!box) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    setActive(Math.round(ratio * (levels.length - 1)));
  };

  const shown = active ?? levels.length - 1;
  const point = points[shown];

  return (
    <div>
      <div className="mb-4 flex items-baseline justify-between gap-4 font-mono-num text-xs text-muted-foreground">
        <span>
          {point.label}
          {point.provisional && " · provisional"}
        </span>
        <span className="text-base text-foreground">{point.level.toFixed(2)}</span>
      </div>
      <div
        ref={frame}
        className="relative h-[240px] touch-none sm:h-[300px] xl:h-[360px]"
        onPointerMove={onMove}
        onPointerLeave={() => setActive(null)}
        role="img"
        aria-label={`${INDEX_NAME}, monthly since ${points[0].label}. Latest ${index.latest.level.toFixed(2)}.`}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          <defs>
            <linearGradient id="index-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(var(--foreground))" stopOpacity="0.10" />
              <stop offset="100%" stopColor="hsl(var(--foreground))" stopOpacity="0" />
            </linearGradient>
          </defs>
          <line
            x1="0"
            x2={W}
            y1={y(100)}
            y2={y(100)}
            stroke="hsl(var(--border-hover))"
            strokeDasharray="4 6"
            vectorEffect="non-scaling-stroke"
          />
          <path d={area} fill="url(#index-fill)" />
          <path d={path} fill="none" stroke="hsl(var(--foreground))" strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
          {active !== null && (
            <line
              x1={x(active)}
              x2={x(active)}
              y1="0"
              y2={H}
              stroke="hsl(var(--border-hover))"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {/* The dot lives outside the stretched SVG so it stays round. */}
        <span
          aria-hidden
          className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-4 ring-background"
          style={{ left: `${(x(shown) / W) * 100}%`, top: `${(y(point.level) / H) * 100}%` }}
        />
      </div>
      <div className="mt-3 flex justify-between gap-4 font-mono-num text-[11px] text-muted-foreground">
        <span>{points[0].label}</span>
        <span className="hidden items-center gap-2 sm:flex">
          <span aria-hidden className="w-5 border-t border-dashed border-border-hover" />
          Base 100 · {BASE_LABEL}
        </span>
        <span>{index.latest.label}</span>
      </div>
    </div>
  );
};

const Stat = ({ label, value, className = "text-foreground" }: { label: string; value: string; className?: string }) => (
  <div className="border-t border-border pt-4">
    <p className="label-mono text-muted-foreground">{label}</p>
    <p className={`mt-2 font-mono-num text-2xl ${className}`}>{value}</p>
  </div>
);

const IndexPreview = () => {
  const { data: index, isLoading, isError } = useCollectorIndex();
  const reveal = useReveal<HTMLDivElement>();

  // The section is the live proof the product is real; if the read fails,
  // leave it out rather than show an empty frame.
  if (isError || (!isLoading && !index)) return null;

  const oneYear = index ? changeOver(index.levels, 12) : 0;
  // The series starts at the base month, so its full span is the change since base.
  const sinceBase = index ? changeOver(index.levels, index.levels.length - 1) : 0;

  return (
    <section id="index" className="border-t border-border">
      <div ref={reveal.ref} className={`mx-auto max-w-7xl px-6 py-24 md:py-32 lg:px-10 ${revealClass(reveal.visible)}`}>
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-4">
            <p className="section-label">Live · updated hourly</p>
            <h2 className="display-lg mt-5 text-foreground">{INDEX_NAME}</h2>
            <p className="mt-6 max-w-sm text-[17px] leading-relaxed text-muted-foreground">
              One number for the collector car market. It tracks the month-to-month price change
              of the most-traded models on Bring a Trailer, weighting each by how much of it sells.
            </p>

            <div className="mt-10 grid grid-cols-2 gap-6">
              <Stat label="Level" value={index ? index.latest.level.toFixed(2) : "—"} />
              <Stat
                label="Models"
                value={index ? String(index.latest.constituents) : "—"}
              />
              <Stat label="1 year" value={index ? formatPct(oneYear) : "—"} className={deltaClass(oneYear)} />
              <Stat
                label={`Since ${BASE_LABEL}`}
                value={index ? formatPct(sinceBase) : "—"}
                className={deltaClass(sinceBase)}
              />
            </div>

            <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3">
              <a href={SIGNUP_URL} className="label-mono text-foreground underline-offset-4 hover:underline">
                Open the dashboard →
              </a>
              <a href={METHODOLOGY_URL} className="label-mono text-muted-foreground transition-colors hover:text-foreground">
                How it's built
              </a>
            </div>
          </div>

          <div className="lg:col-span-8">
            <div className="rounded-xl border border-border bg-surface p-6 md:p-8">
              {index ? <Chart index={index} /> : <div className="h-[300px] animate-pulse bg-muted/40 xl:h-[400px]" />}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default IndexPreview;
