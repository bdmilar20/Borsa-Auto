import { useParams, Link, useNavigate } from "react-router-dom";
import { useState, useMemo } from "react";
import { LineChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import AppLayout from "@/components/layout/AppLayout";
import SectionLabel from "@/components/shared/SectionLabel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import Sparkline from "@/components/shared/Sparkline";
import { cars, brandMeta, monthLabels60 } from "@/data/mockData";

const LINE_COLORS = [
  "hsl(45, 93%, 47%)",   // amber
  "hsl(142, 71%, 45%)",  // green
  "hsl(217, 91%, 60%)",  // blue
  "hsl(0, 84%, 60%)",    // red
  "hsl(280, 67%, 60%)",  // purple
  "hsl(180, 60%, 50%)",  // teal
];

type SortKey = "performance" | "price" | "volume";

const timeRanges = [
  { label: "1Y", months: 12 },
  { label: "3Y", months: 36 },
  { label: "5Y", months: 60 },
];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg px-3 py-2 text-xs border border-border" style={{ backgroundColor: '#1A1A1E' }}>
      <p className="text-muted-foreground mb-1">{label}</p>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="text-foreground">{p.name}</span>
          <span className="text-foreground tabular-nums ml-auto">${p.value?.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
};

const BrandPage = () => {
  const { make } = useParams();
  const navigate = useNavigate();
  const [range, setRange] = useState(60);
  const [sortKey, setSortKey] = useState<SortKey>("performance");

  const decodedMake = decodeURIComponent(make || "");
  const brandCars = useMemo(
    () => cars.filter(c => c.make.toLowerCase() === decodedMake.toLowerCase()),
    [decodedMake]
  );
  const meta = brandMeta.find(b => b.make.toLowerCase() === decodedMake.toLowerCase());

  if (brandCars.length === 0) {
    return (
      <AppLayout>
        <Link to="/dashboard" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-amber transition-colors mb-4">
          ← Dashboard
        </Link>
        <h1 className="text-2xl font-semibold text-foreground">Brand not found</h1>
      </AppLayout>
    );
  }

  const displayMake = brandCars[0].make;

  // Stats
  const modelsTracked = brandCars.length;
  const avg6mo = brandCars.reduce((s, c) => s + c.change6mo, 0) / brandCars.length;
  const bestPerformer = [...brandCars].sort((a, b) => b.change6mo - a.change6mo)[0];

  // Chart data
  const chartData = useMemo(() => {
    const sliceLen = range;
    const labels = monthLabels60.slice(-sliceLen);
    return labels.map((label, i) => {
      const point: any = { label };
      brandCars.forEach(c => {
        point[c.model] = c.priceHistory.slice(-sliceLen)[i];
      });
      return point;
    });
  }, [brandCars, range]);

  // Sorted models
  const sortedCars = useMemo(() => {
    const sorted = [...brandCars];
    if (sortKey === "performance") sorted.sort((a, b) => b.change6mo - a.change6mo);
    else if (sortKey === "price") sorted.sort((a, b) => b.avgPrice - a.avgPrice);
    else sorted.sort((a, b) => b.auctionVolume - a.auctionVolume);
    return sorted;
  }, [brandCars, sortKey]);

  const insightPanel = (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-5">
        <SectionLabel className="mb-3">BRAND INSIGHT</SectionLabel>
        <p className="text-sm text-muted-foreground leading-relaxed">
          {meta?.insight || `${displayMake} continues to attract collector interest across multiple model lines.`}
        </p>
      </div>

      {meta?.notableSales && (
        <div className="rounded-xl border border-border bg-card p-5">
          <SectionLabel className="mb-3">NOTABLE SALES</SectionLabel>
          <div className="space-y-3">
            {meta.notableSales.map((sale, i) => (
              <div key={i} className="border-b border-border pb-3 last:border-0 last:pb-0">
                <p className="text-sm text-foreground font-medium">{sale.car}</p>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-xs text-muted-foreground">{sale.date}</span>
                  <span className="text-sm text-foreground tabular-nums font-medium">${sale.price.toLocaleString()}</span>
                </div>
                <p className={`text-xs mt-0.5 ${sale.vsEstimate.includes("above") ? "text-up" : sale.vsEstimate.includes("below") ? "text-down" : "text-muted-foreground"}`}>
                  {sale.vsEstimate}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <AppLayout rightPanel={insightPanel}>
      <Link to="/dashboard" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-amber transition-colors mb-4">
        ← Dashboard
      </Link>

      {/* Header */}
      <div className="mb-8">
        <h1 className="text-4xl font-semibold text-foreground">{displayMake}</h1>
        {meta && (
          <p className="text-sm text-muted-foreground mt-1">
            {meta.country} · Est. {meta.founded} · {meta.segment}
          </p>
        )}
        <div className="flex items-center gap-6 mt-4">
          <div className="text-sm">
            <span className="text-muted-foreground">{modelsTracked} models</span>
          </div>
          <div className="text-sm">
            <span className={avg6mo >= 0 ? "text-up" : "text-down"}>
              {avg6mo >= 0 ? "↑" : "↓"} {avg6mo >= 0 ? "+" : ""}{avg6mo.toFixed(1)}% avg
            </span>
          </div>
          <div className="text-sm">
            <span className="text-amber">🔥 {bestPerformer.model} {bestPerformer.change6mo >= 0 ? "+" : ""}{bestPerformer.change6mo.toFixed(1)}%</span>
          </div>
        </div>
      </div>

      {/* Brand Price Chart */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <SectionLabel>BRAND PRICE HISTORY</SectionLabel>
          <div className="flex gap-1">
            {timeRanges.map(r => (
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
        </div>
        <div className="h-[320px] rounded-xl border border-border bg-card p-4">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'hsl(240, 5%, 47%)' }} tickLine={false} axisLine={false} interval={Math.floor(chartData.length / 6)} />
              <YAxis tick={{ fontSize: 10, fill: 'hsl(240, 5%, 47%)' }} tickLine={false} axisLine={false} tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} width={50} />
              <Tooltip content={<CustomTooltip />} />
              {brandCars.map((c, i) => (
                <Line
                  key={c.id}
                  type="monotone"
                  dataKey={c.model}
                  name={c.model}
                  stroke={LINE_COLORS[i % LINE_COLORS.length]}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="flex flex-wrap gap-4 mt-3">
          {brandCars.map((c, i) => (
            <div key={c.id} className="flex items-center gap-2 text-xs">
              <div className="h-2 w-2 rounded-full" style={{ backgroundColor: LINE_COLORS[i % LINE_COLORS.length] }} />
              <span className="text-muted-foreground">{c.model}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Model Grid */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <SectionLabel>MODELS</SectionLabel>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <span>Sort by:</span>
            {(["performance", "price", "volume"] as SortKey[]).map(k => (
              <button
                key={k}
                onClick={() => setSortKey(k)}
                className={`px-2 py-1 rounded-md capitalize transition-colors ${
                  sortKey === k ? "text-foreground font-medium" : "hover:text-foreground"
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {sortedCars.map(c => {
            const borderColor = c.change6mo > 5 ? "border-l-up" : c.change6mo >= 0 ? "border-l-amber" : "border-l-down";
            return (
              <div
                key={c.id}
                onClick={() => navigate(`/car/${c.id}`)}
                className={`rounded-xl border border-border bg-card p-5 cursor-pointer transition-colors hover:border-border-hover border-l-[3px] ${borderColor}`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-base font-medium text-foreground">{c.model}</p>
                    <p className="text-xs text-muted-foreground">{c.yearStart}–{c.yearEnd}</p>
                  </div>
                  <Sparkline data={c.priceHistory} positive={c.change6mo >= 0} />
                </div>
                <div className="flex items-end justify-between mt-3">
                  <p className="text-[22px] font-semibold text-foreground tabular-nums">${c.avgPrice.toLocaleString()}</p>
                  <DeltaBadge value={c.change6mo} className="text-sm" />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppLayout>
  );
};

export default BrandPage;
