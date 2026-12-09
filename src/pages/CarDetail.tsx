import { useParams, Link, useNavigate } from "react-router-dom";
import { useMemo, useState } from "react";
import { AreaChart, Area, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceDot } from "recharts";
import AppLayout from "@/components/layout/AppLayout";
import SectionLabel from "@/components/shared/SectionLabel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import Sparkline from "@/components/shared/Sparkline";
import RangeChips from "@/components/shared/RangeChips";
import { cars, monthLabels60, auctionResults, defaultAnnotations } from "@/data/mockData";
import { Star, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { toggleWatch, useWatchlist } from "@/lib/watchlist";
import { hoveredIndex } from "@/lib/chartHover";
import {
  RangeKey,
  changeOver,
  formatUsd,
  monthsIn,
  rangeLabel,
  toPercentChange,
  windowOf,
} from "@/lib/marketMetrics";

const tabs = ["PRICE HISTORY", "AUCTION RESULTS", "MARKET ANALYSIS"];

/** Placeholder valuation band. Not derived from anything yet. */
const VALUE_BAND: [number, number] = [105_000, 138_000];

/**
 * Sentiment is an opinion, not a measured price change, so it is rendered in
 * neutral type. Colouring "Bullish" green would put an editorial judgement in
 * the same visual language as an actual gain — and once green means "good
 * news", it stops reliably meaning "this went up".
 */
const SentimentGauge = ({ label, explanation }: { label: string; explanation: string }) => {
  const Icon = label === "Bullish" ? TrendingUp : label === "Bearish" ? TrendingDown : Minus;

  return (
    <div className="mt-6 rounded-xl border border-border bg-card p-5">
      <SectionLabel className="mb-3">MARKET SENTIMENT</SectionLabel>
      <div className="mb-2 flex items-center gap-2">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <span className="text-lg font-semibold text-foreground">{label}</span>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">{explanation}</p>
    </div>
  );
};

const CarDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const car = cars.find(c => c.id === id) || cars[0];
  const [range, setRange] = useState<RangeKey>("5Y");
  const [activeTab, setActiveTab] = useState(0);
  /** Index of the month the pointer is over, or null when it is off the chart. */
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const months = monthsIn(range);
  const watchlist = useWatchlist();
  const watched = watchlist.includes(car.id);

  const chartData = useMemo(() => {
    const prices = windowOf(car.priceHistory, months);
    const labels = windowOf(monthLabels60, months);
    return prices.map((price, i) => ({ price, label: labels[i] }));
  }, [car.priceHistory, months]);

  /**
   * The header doubles as the chart's readout.
   *
   * Dragging across the line rewrites the price and the change beside it, which
   * is the one interaction that makes a price chart feel like an instrument
   * rather than a picture. When the pointer leaves, both fall back to the close
   * of the window — no empty state, no flicker.
   */
  const activeIndex = hoverIndex != null && chartData[hoverIndex] ? hoverIndex : null;
  const headlinePrice = activeIndex != null ? chartData[activeIndex].price : car.avgPrice;
  const baseline = chartData[0]?.price ?? car.avgPrice;
  const headlineChange =
    activeIndex != null
      ? ((chartData[activeIndex].price - baseline) / baseline) * 100
      : changeOver(car.priceHistory, months);

  // Annotations that fall inside the current window.
  const offset = car.priceHistory.length - chartData.length;
  const annotations = defaultAnnotations
    .filter((a) => a.monthIndex >= offset && a.monthIndex < car.priceHistory.length)
    .map((a) => ({ ...a, rangeIndex: a.monthIndex - offset }));

  const positive = headlineChange >= 0;
  // Token-driven: this was `hsl(142, 71%, 45%)` / `hsl(0, 84%, 60%)`, hardcoded
  // hues that no longer matched --up and --down after the palette change.
  const color = positive ? "hsl(var(--up))" : "hsl(var(--down))";

  // Clamped so the marker cannot hang off the rounded ends of the track.
  const valuePosition = Math.min(
    97,
    Math.max(3, ((car.avgPrice - VALUE_BAND[0]) / (VALUE_BAND[1] - VALUE_BAND[0])) * 100),
  );

  // Similar cars
  const similarCars = (car.similarCars || [])
    .map(sid => cars.find(c => c.id === sid))
    .filter(Boolean) as typeof cars;

  const rightPanel = (
    <div className="space-y-6">
      {/* Value Estimator */}
      {/* This card used to repeat the hero price verbatim, 300px to its right,
          and hang the thresholds off two colour-coded pills that wrapped onto
          two lines. It now leads with the thing the header does not say: where
          this car's average sits inside the band buyers actually pay. */}
      <div className="rounded-xl border border-border bg-card p-5">
        <SectionLabel className="mb-3">ESTIMATED MARKET VALUE</SectionLabel>

        <div className="relative h-1 rounded-full bg-muted" role="presentation">
          <span
            className="absolute top-1/2 h-2.5 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
            style={{ left: `${valuePosition}%` }}
          />
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-muted-foreground">
          <span>{formatUsd(VALUE_BAND[0])}</span>
          <span>{formatUsd(VALUE_BAND[1])}</span>
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          Typical range for a good example. This model averages{" "}
          <span className="tabular-nums text-foreground">{formatUsd(car.avgPrice)}</span>, or 87% of
          its peak.
        </p>

        <dl className="mt-4 space-y-2 border-t border-border pt-3 text-sm">
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">Deal below</dt>
            <dd className="tabular-nums text-foreground">{formatUsd(92_000)}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">Premium above</dt>
            <dd className="tabular-nums text-foreground">{formatUsd(148_000)}</dd>
          </div>
        </dl>
      </div>

      {/* Cost of Ownership */}
      <div className="rounded-xl border border-border bg-card p-5">
        <SectionLabel className="mb-3">COST OF OWNERSHIP / YR</SectionLabel>
        <div className="space-y-2 text-sm">
          {[["Insurance est.", "$3,200"], ["Maintenance", "$4,500"], ["Storage (opt.)", "$1,800"]].map(([l, v]) => (
            <div key={l} className="flex justify-between">
              <span className="text-muted-foreground">{l}</span>
              <span className="text-muted-foreground tabular-nums">{v}</span>
            </div>
          ))}
          <div className="border-t border-border pt-2 flex justify-between font-medium">
            <span className="text-foreground">Total</span>
            <span className="text-foreground tabular-nums">$9,500</span>
          </div>
        </div>
      </div>

      {/* Value Factors */}
      <div className="rounded-xl border border-border bg-card p-5">
        <SectionLabel className="mb-3">VALUE IMPACT</SectionLabel>
        <div className="space-y-2.5">
          {[
            { label: "Matching numbers", value: 18, positive: true },
            { label: "Original engine", value: 14, positive: true },
            { label: "Full history docs", value: 9, positive: true },
            { label: "Repaint", value: 12, positive: false },
            { label: "Modifications", value: 15, positive: false },
            { label: "High mileage", value: 8, positive: false },
          ].map((f) => (
            <div key={f.label} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">{f.label}</span>
                <span className={f.positive ? "text-up" : "text-down"}>
                  {f.positive ? "+" : "–"}{f.value}%
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                <div
                  className={`h-full rounded-full ${f.positive ? 'bg-up' : 'bg-down'}`}
                  style={{ width: `${f.value * 3}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <button className="h-11 w-full rounded-lg bg-highlight text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
        Add to My Garage
      </button>

      {/* Bound to the same store the dashboard rail reads, so starring here
          shows up there. It used to write to component-local state that was
          discarded on navigation. */}
      <button
        onClick={() => toggleWatch(car.id)}
        aria-pressed={watched}
        className={`flex h-11 w-full items-center justify-center gap-2 rounded-lg border text-sm font-semibold transition-colors ${
          watched
            ? "border-foreground bg-foreground/10 text-foreground"
            : "border-highlight text-highlight hover:bg-highlight/10"
        }`}
      >
        <Star className="h-4 w-4" fill={watched ? "currentColor" : "none"} strokeWidth={1.5} />
        {watched ? "Tracking" : "Track this model"}
      </button>

      <button className="h-11 w-full rounded-lg border border-highlight text-sm font-semibold text-highlight transition-colors hover:bg-highlight/10">
        Set Price Alert
      </button>
    </div>
  );

  return (
    <AppLayout rightPanel={rightPanel}>
      {/* Back link + Breadcrumb */}
      <Link to="/dashboard" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-highlight transition-colors mb-4">
        ← Back to Screener
      </Link>
      <div className="text-xs text-muted-foreground mb-4">
        <Link to="/dashboard" className="hover:text-foreground">Dashboard</Link>
        {" / "}
        <Link to={`/brand/${encodeURIComponent(car.make)}`} className="hover:text-foreground">{car.make}</Link>
        {" / "}
        <span className="text-foreground">{car.model}</span>
      </div>

      {/* Hero row */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="font-display text-[32px] leading-tight text-foreground">{car.make} {car.model}</h1>
          <p className="text-sm text-muted-foreground">{car.yearStart}–{car.yearEnd} · Collector market</p>
        </div>
        <div className="text-right">
          <p className="hero-number-lg tabular-nums">{formatUsd(headlinePrice)}</p>
          <div className="flex items-baseline justify-end gap-2">
            <DeltaBadge value={headlineChange} className="text-base" />
            <span className="text-xs text-muted-foreground">
              {activeIndex != null ? chartData[activeIndex].label : `over ${rangeLabel(range)}`}
            </span>
          </div>
        </div>
      </div>

      {/* Chart with annotations */}
      <div className="relative mb-4 h-[280px] 2xl:h-[360px] min-[2200px]:h-[420px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={chartData}
            margin={{ top: 24, right: 4, bottom: 0, left: 0 }}
            onMouseMove={(state) => setHoverIndex(hoveredIndex(state))}
            onMouseLeave={() => setHoverIndex(null)}
          >
            <defs>
              <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.12} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="label" hide />
            {/* Padding the domain keeps the line off the frame's edges without
                a visible axis. */}
            <YAxis hide domain={["dataMin", "dataMax"]} padding={{ top: 8, bottom: 8 }} />
            {/* No tooltip box: the header above is the readout, so all this
                needs to draw is the crosshair. */}
            <Tooltip
              content={() => null}
              cursor={{ stroke: "hsl(var(--border-hover))", strokeDasharray: "3 3" }}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="price"
              stroke={color}
              strokeWidth={2}
              fill="url(#areaGrad)"
              dot={false}
              activeDot={{ r: 3.5, fill: color, stroke: "hsl(var(--background))", strokeWidth: 2 }}
              isAnimationActive={false}
            />
            {annotations.map((ann) => (
              <ReferenceDot
                key={ann.label}
                x={chartData[ann.rangeIndex]?.label}
                y={chartData[ann.rangeIndex]?.price}
                r={2.5}
                fill="hsl(var(--muted-foreground))"
                stroke="none"
                label={{
                  value: ann.label,
                  position: "top",
                  offset: 10,
                  fontSize: 10,
                  fill: "hsl(var(--muted-foreground))",
                }}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="mb-8 flex items-center justify-between">
        <RangeChips value={range} onChange={setRange} label="Price chart time range" />
        <p className="text-[11px] text-muted-foreground">
          Hover the chart to read any month
        </p>
      </div>

      {/* Content tabs */}
      <div className="flex gap-1 border-b border-border mb-6">
        {tabs.map((t, i) => (
          <button
            key={t}
            onClick={() => setActiveTab(i)}
            className={`px-4 py-2.5 text-xs font-medium uppercase tracking-[0.08em] transition-colors border-b-2 -mb-px ${
              activeTab === i
                ? "border-highlight text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {activeTab === 0 && (
        <div>
          {car.description && (
            <div className="rounded-xl border border-border bg-card p-5">
              <SectionLabel className="mb-2">WHY THIS CAR?</SectionLabel>
              <p className="max-w-prose text-sm text-muted-foreground leading-relaxed">{car.description}</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 1 && (
        <div className="rounded-xl border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                {["Date", "Mileage", "Color", "Condition", "Sale Price", "Notes"].map(h => (
                  <th key={h} className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {auctionResults.map((r, i) => (
                <tr key={i} className="border-b border-border hover:bg-surface-hover transition-colors">
                  <td className="px-4 py-3 text-muted-foreground">{r.date}</td>
                  <td className="px-4 py-3 text-muted-foreground tabular-nums">{r.mileage}</td>
                  <td className="px-4 py-3 text-muted-foreground">{r.color}</td>
                  <td className="px-4 py-3 text-muted-foreground">{r.condition}</td>
                  <td className="px-4 py-3 text-foreground tabular-nums font-medium">
                    ${r.price.toLocaleString()}
                    {r.noReserve && <span className="ml-2 text-[10px] text-up font-medium border border-up/30 rounded px-1 py-0.5">NR</span>}
                    {r.reserveNotMet && <span className="ml-2 text-[10px] text-down font-medium border border-down/30 rounded px-1 py-0.5">RNM</span>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{r.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 2 && (
        <div>
          <div className="grid grid-cols-3 gap-3 mb-6">
            <div className="rounded-xl border border-border bg-card p-5">
              <SectionLabel className="mb-2">Appreciation Rate</SectionLabel>
              {/* This was `+{value}%` hardcoded to `text-up`, so a declining car
                  rendered "+−16.5%" in green. */}
              <p className="text-2xl font-semibold">
                <DeltaBadge value={car.change1yr} showArrow={false} />
                <span className="text-sm font-normal text-muted-foreground"> / yr</span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-5">
              <SectionLabel className="mb-2">Liquidity Score</SectionLabel>
              <p className="text-2xl font-semibold text-foreground">{Math.min(9.5, Math.max(2, car.auctionVolume / 15)).toFixed(1)}<span className="text-sm font-normal text-muted-foreground"> / 10</span></p>
            </div>
            <div className="rounded-xl border border-border bg-card p-5">
              <SectionLabel className="mb-2">Buy Signal</SectionLabel>
              <p className={`text-2xl font-semibold ${car.change1yr > 10 ? 'text-up' : car.change1yr < 0 ? 'text-down' : 'text-highlight'}`}>
                {car.change1yr > 10 ? 'BUY' : car.change1yr < 0 ? 'HOLD' : 'NEUTRAL'}
              </p>
            </div>
          </div>
          <div className="space-y-4 text-sm text-muted-foreground leading-relaxed">
            <p>{car.description || `The ${car.make} ${car.model} continues to demonstrate steady appreciation driven by increasing collector interest.`}</p>
            <p>Market liquidity remains healthy with {car.auctionVolume} auction results tracked in the past 12 months. The current average sits at 87% of the 2024 peak, suggesting the market has consolidated after rapid gains.</p>
          </div>
        </div>
      )}

      {/* Market Sentiment */}
      {car.sentiment && (
        <SentimentGauge label={car.sentiment.label} explanation={car.sentiment.explanation} />
      )}

      {/* Similar Cars */}
      {similarCars.length > 0 && (
        <div className="mt-8">
          <SectionLabel className="mb-3">SIMILAR CARS</SectionLabel>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 min-[1800px]:grid-cols-4">
            {similarCars.map(sc => (
              <div
                key={sc.id}
                role="link"
                tabIndex={0}
                onClick={() => navigate(`/car/${sc.id}`)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    navigate(`/car/${sc.id}`);
                  }
                }}
                className="cursor-pointer rounded-xl border border-border bg-card p-5 transition-colors duration-150 hover:border-border-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <p className="mb-1 text-[15px] font-medium text-foreground">{sc.make} {sc.model}</p>
                <p className="mb-2 text-xs text-muted-foreground">{sc.yearStart}–{sc.yearEnd}</p>
                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-lg font-semibold tabular-nums text-foreground">{formatUsd(sc.avgPrice)}</p>
                    <DeltaBadge value={changeOver(sc.priceHistory, months)} className="text-xs" />
                  </div>
                  <Sparkline
                    data={toPercentChange(windowOf(sc.priceHistory, months))}
                    positive={changeOver(sc.priceHistory, months) >= 0}
                    width={40}
                    height={20}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </AppLayout>
  );
};

export default CarDetail;
