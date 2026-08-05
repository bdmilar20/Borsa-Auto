import { useParams, Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import { AreaChart, Area, ResponsiveContainer, Tooltip, XAxis, ReferenceDot, ReferenceLine } from "recharts";
import AppLayout from "@/components/layout/AppLayout";
import SectionLabel from "@/components/shared/SectionLabel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import Sparkline from "@/components/shared/Sparkline";
import { cars, monthLabels60, auctionResults, defaultWatchlists, defaultAnnotations } from "@/data/mockData";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Check, Plus, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { ChartTooltipProps } from "@/lib/chartTooltip";

const timeRanges = [
  { label: "3M", months: 3 },
  { label: "6M", months: 6 },
  { label: "1Y", months: 12 },
  { label: "3Y", months: 36 },
  { label: "5Y", months: 60 },
];

const tabs = ["PRICE HISTORY", "AUCTION RESULTS", "MARKET ANALYSIS"];

const CustomTooltip = ({ active, payload, label }: ChartTooltipProps) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg px-3 py-2 text-xs" style={{ backgroundColor: '#1A1A1E' }}>
      <p className="text-foreground font-medium">{label}</p>
      <p className="text-foreground tabular-nums">${payload[0].value?.toLocaleString()}</p>
    </div>
  );
};

const SentimentGauge = ({ label, explanation }: { label: string; explanation: string }) => {
  const icon = label === "Bullish" ? <TrendingUp className="h-4 w-4 text-up" /> :
               label === "Bearish" ? <TrendingDown className="h-4 w-4 text-down" /> :
               <Minus className="h-4 w-4 text-highlight" />;
  const color = label === "Bullish" ? "text-up" : label === "Bearish" ? "text-down" : "text-highlight";

  return (
    <div className="rounded-xl border border-border bg-card p-5 mt-6">
      <SectionLabel className="mb-3">MARKET SENTIMENT</SectionLabel>
      <div className="flex items-center gap-2 mb-2">
        {icon}
        <span className={`text-lg font-semibold ${color}`}>{label}</span>
      </div>
      <p className="text-sm text-muted-foreground leading-relaxed">{explanation}</p>
    </div>
  );
};

const CarDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const car = cars.find(c => c.id === id) || cars[0];
  const [range, setRange] = useState(60);
  const [activeTab, setActiveTab] = useState(0);
  const [selectedWatchlists, setSelectedWatchlists] = useState<Set<string>>(new Set());

  const chartData = car.priceHistory.slice(-range).map((price, i) => ({
    price,
    label: monthLabels60.slice(-range)[i],
  }));

  // Compute annotations that fall within the current range
  const offset = 60 - range;
  const annotations = defaultAnnotations
    .filter(a => a.monthIndex >= offset && a.monthIndex < 60)
    .map(a => ({ ...a, rangeIndex: a.monthIndex - offset }));

  const positive = car.change6mo >= 0;
  const color = positive ? "hsl(142, 71%, 45%)" : "hsl(0, 84%, 60%)";

  const toggleWatchlist = (wlId: string) => {
    setSelectedWatchlists(prev => {
      const next = new Set(prev);
      if (next.has(wlId)) next.delete(wlId);
      else next.add(wlId);
      return next;
    });
  };

  // Similar cars
  const similarCars = (car.similarCars || [])
    .map(sid => cars.find(c => c.id === sid))
    .filter(Boolean) as typeof cars;

  const rightPanel = (
    <div className="space-y-6">
      {/* Value Estimator */}
      <div className="rounded-xl border border-border bg-card p-5">
        <SectionLabel className="mb-3">ESTIMATED MARKET VALUE</SectionLabel>
        <p className="text-sm text-muted-foreground mb-1">$105,000 – $138,000</p>
        <p className="hero-number-lg mb-1">${car.avgPrice.toLocaleString()}</p>
        <p className="text-xs text-muted-foreground mb-4">87% of peak value</p>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Deal threshold</span>
            <span className="rounded-full border border-up px-2 py-0.5 text-xs text-up">{"< $92,000 · DEAL"}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Premium territory</span>
            <span className="rounded-full border border-highlight px-2 py-0.5 text-xs text-highlight">{"> $148,000 · PREMIUM"}</span>
          </div>
        </div>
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

      <button className="w-full h-11 rounded-lg bg-highlight text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity">
        + Add to My Garage
      </button>

      {/* Add to Watchlist */}
      <Popover>
        <PopoverTrigger asChild>
          <button className="w-full h-11 rounded-lg border border-highlight text-highlight font-semibold text-sm hover:bg-highlight/10 transition-colors">
            Add to Watchlist
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-2 bg-card border-border" align="center">
          <div className="space-y-1">
            {defaultWatchlists.map(wl => (
              <button
                key={wl.id}
                onClick={() => toggleWatchlist(wl.id)}
                className="w-full flex items-center gap-3 px-3 py-2 text-sm text-foreground hover:bg-surface-hover rounded-md transition-colors"
              >
                <div className={`h-4 w-4 rounded border flex items-center justify-center ${
                  selectedWatchlists.has(wl.id) ? 'bg-highlight border-highlight' : 'border-border'
                }`}>
                  {selectedWatchlists.has(wl.id) && <Check className="h-3 w-3 text-primary-foreground" />}
                </div>
                {wl.name}
              </button>
            ))}
            <div className="border-t border-border pt-1 mt-1">
              <button className="w-full flex items-center gap-3 px-3 py-2 text-sm text-highlight hover:bg-surface-hover rounded-md transition-colors">
                <Plus className="h-4 w-4" />
                Create new watchlist
              </button>
            </div>
          </div>
        </PopoverContent>
      </Popover>

      <button className="w-full h-11 rounded-lg border border-highlight text-highlight font-semibold text-sm hover:bg-highlight/10 transition-colors">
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
          <p className="hero-number-lg">${car.avgPrice.toLocaleString()}</p>
          <DeltaBadge value={car.change6mo} prefix="6mo " className="text-base" />
        </div>
      </div>

      {/* Chart with annotations */}
      <div className="h-[280px] mb-4 relative">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData}>
            <defs>
              <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.12} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="label" hide />
            <Tooltip content={<CustomTooltip />} />
            <Area type="monotone" dataKey="price" stroke={color} strokeWidth={2} fill="url(#areaGrad)" dot={false} />
            {annotations.map((ann) => (
              <ReferenceDot
                key={ann.label}
                x={chartData[ann.rangeIndex]?.label}
                y={chartData[ann.rangeIndex]?.price}
                r={3}
                fill="hsl(var(--foreground))"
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

      {/* Time range pills */}
      <div className="flex gap-1 mb-8">
        {timeRanges.map((r) => (
          <button
            key={r.label}
            onClick={() => setRange(r.months)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              range === r.months
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {r.label}
          </button>
        ))}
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
          <p className="text-sm text-muted-foreground mb-4">Price chart shown above. Select a time range to explore historical pricing data.</p>
          {car.description && (
            <div className="rounded-xl border border-border bg-card p-5">
              <SectionLabel className="mb-2">WHY THIS CAR?</SectionLabel>
              <p className="text-sm text-muted-foreground leading-relaxed">{car.description}</p>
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
              <p className="text-2xl font-semibold text-up">+{car.change1yr.toFixed(1)}%<span className="text-sm font-normal text-muted-foreground"> / yr</span></p>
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
          <div className="grid grid-cols-3 gap-3">
            {similarCars.map(sc => (
              <div
                key={sc.id}
                onClick={() => navigate(`/car/${sc.id}`)}
                className="rounded-xl border border-border bg-card p-5 cursor-pointer transition-colors hover:border-border-hover"
              >
                <p className="text-[15px] font-medium text-foreground mb-1">{sc.make} {sc.model}</p>
                <p className="text-xs text-muted-foreground mb-2">{sc.yearStart}–{sc.yearEnd}</p>
                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-lg font-semibold text-foreground tabular-nums">${sc.avgPrice.toLocaleString()}</p>
                    <DeltaBadge value={sc.change1yr} className="text-xs" />
                  </div>
                  <Sparkline data={sc.priceHistory} positive={sc.change1yr >= 0} width={40} height={20} />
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
