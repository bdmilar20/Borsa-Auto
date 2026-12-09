import { useParams, Link, useNavigate } from "react-router-dom";
import { useMemo, useState } from "react";
import AppLayout from "@/components/layout/AppLayout";
import SectionLabel from "@/components/shared/SectionLabel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import Sparkline from "@/components/shared/Sparkline";
import StockChart from "@/components/charts/StockChart";
import { USD_FORMAT, modelPoints } from "@/components/charts/adapters";
import type { ChartReadout } from "@/components/charts/types";
import PanelMessage from "@/components/shared/PanelMessage";
import { useMarketModels, useModelSales } from "@/lib/auctionsQueries";
import { quantile, type MarketModel } from "@/lib/marketModel";
import { Star } from "lucide-react";
import { toggleWatch, useWatchlist } from "@/lib/watchlist";
import {
  RangeKey,
  changeOver,
  formatUsd,
  monthsIn,
  toPercentChange,
  windowOf,
} from "@/lib/marketMetrics";

const tabs = ["PRICE HISTORY", "AUCTION RESULTS", "MARKET ANALYSIS"];

/** Sales this far back feed the value band; older prices describe a different market. */
const BAND_DAYS = 730;
/** Below this many sales a percentile band is noise. */
const MIN_BAND_SALES = 5;

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

/** Resolves `/car/:make/:model` to a model, then renders it once loaded. */
const CarDetail = () => {
  const { make, model } = useParams();
  const id = `${make}/${model}`;
  const { data: models, isLoading, isError } = useMarketModels();
  const car = models?.find((c) => c.id === id);

  if (car) return <CarDetailView key={car.id} car={car} models={models} />;

  return (
    <AppLayout>
      <Link to="/dashboard" className="mb-4 inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-highlight">
        ← Back to Screener
      </Link>
      {isLoading ? (
        <PanelMessage busy>Loading model…</PanelMessage>
      ) : isError ? (
        <PanelMessage>Market data is unavailable right now.</PanelMessage>
      ) : (
        <h1 className="font-display text-[30px] leading-tight text-foreground">Model not found</h1>
      )}
    </AppLayout>
  );
};

const CarDetailView = ({ car, models }: { car: MarketModel; models: MarketModel[] }) => {
  const navigate = useNavigate();
  const { data: sales = [], isLoading: salesLoading, isError: salesError } = useModelSales(car.id);
  const [range, setRange] = useState<RangeKey>("5Y");
  const [activeTab, setActiveTab] = useState(0);
  const months = monthsIn(range);
  const watchlist = useWatchlist();
  const watched = watchlist.includes(car.id);

  const points = useMemo(() => modelPoints(car), [car]);

  /**
   * The value band is the spread of real hammer prices over the last two
   * years: the middle half of sales is the typical range, the outer tenths are
   * where a car is a deal or a premium example.
   */
  const band = useMemo(() => {
    const cutoff = new Date(Date.now() - BAND_DAYS * 86_400_000).toISOString().slice(0, 10);
    const prices = sales
      .filter((s) => s.outcome === "sold" && s.soldDate >= cutoff)
      .map((s) => s.soldPrice);
    if (prices.length < MIN_BAND_SALES) return null;
    return {
      count: prices.length,
      p10: quantile(prices, 0.1),
      p25: quantile(prices, 0.25),
      p75: quantile(prices, 0.75),
      p90: quantile(prices, 0.9),
    };
  }, [sales]);

  // Clamped so the marker cannot hang off the rounded ends of the track.
  const valuePosition = band
    ? Math.min(97, Math.max(3, ((car.avgPrice - band.p25) / (band.p75 - band.p25 || 1)) * 100))
    : 50;

  const peak = Math.max(...car.priceHistory);
  const change1yr = changeOver(car.priceHistory, 12);

  // No editorial "similar cars" exist in the data, so these are the same
  // marque's models closest in price that still trade.
  const similarCars = useMemo(
    () =>
      models
        .filter((c) => c.make === car.make && c.id !== car.id && c.auctionVolume > 0)
        .sort((a, b) => Math.abs(a.avgPrice - car.avgPrice) - Math.abs(b.avgPrice - car.avgPrice))
        .slice(0, 3),
    [models, car],
  );

  const rightPanel = (
    <div className="space-y-6">
      {/* Value Estimator */}
      {/* This card used to repeat the hero price verbatim, 300px to its right,
          and hang the thresholds off two colour-coded pills that wrapped onto
          two lines. It now leads with the thing the header does not say: where
          this car's average sits inside the band buyers actually pay. */}
      <div className="rounded-xl border border-border bg-card p-5">
        <SectionLabel className="mb-3">ESTIMATED MARKET VALUE</SectionLabel>

        {band ? (
          <>
            <div className="relative h-1 rounded-full bg-muted" role="presentation">
              <span
                className="absolute top-1/2 h-2.5 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
                style={{ left: `${valuePosition}%` }}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-muted-foreground">
              <span>{formatUsd(band.p25)}</span>
              <span>{formatUsd(band.p75)}</span>
            </div>

            <p className="mt-3 text-xs text-muted-foreground">
              Middle half of {band.count} sales in the last two years. The current median is{" "}
              <span className="tabular-nums text-foreground">{formatUsd(car.avgPrice)}</span>, or{" "}
              {Math.round((car.avgPrice / peak) * 100)}% of its five-year high.
            </p>

            <dl className="mt-4 space-y-2 border-t border-border pt-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">Deal below</dt>
                <dd className="tabular-nums text-foreground">{formatUsd(band.p10)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">Premium above</dt>
                <dd className="tabular-nums text-foreground">{formatUsd(band.p90)}</dd>
              </div>
            </dl>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">
            {salesLoading
              ? "Loading recent sales…"
              : `Fewer than ${MIN_BAND_SALES} sales in the last two years — not enough for a value range.`}
          </p>
        )}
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
        <p className="mt-3 text-[11px] text-muted-foreground/60">Illustrative. Not yet derived from data.</p>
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
        <p className="mt-3 text-[11px] text-muted-foreground/60">Illustrative. Not yet derived from data.</p>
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

      {/* The chart owns the readout: hovering or dragging rewrites the price and
          change beside the title, and falls back to the window's close. */}
      <StockChart
        points={points}
        format={USD_FORMAT}
        range={range}
        onRangeChange={setRange}
        label={`${car.make} ${car.model} price history`}
        height="h-[300px] 2xl:h-[380px] min-[2200px]:h-[440px]"
        className="mb-8"
        header={(r: ChartReadout) => (
          <div className="flex items-start justify-between">
            <div>
              <h1 className="font-display text-[32px] leading-tight text-foreground">{car.make} {car.model}</h1>
              <p className="text-sm text-muted-foreground">
                {car.yearStart}–{car.yearEnd} · {car.totalSales.toLocaleString("en-US")} sales on Bring a Trailer
                {car.lastSaleDate && ` · last ${formatDate(car.lastSaleDate)}`}
              </p>
            </div>
            <div className="text-right">
              <p className="hero-number-lg tabular-nums">{formatUsd(r.value ?? car.avgPrice)}</p>
              <div className="flex items-baseline justify-end gap-2">
                {r.change != null && <DeltaBadge value={r.change} className="text-base" />}
                <span className="font-mono text-xs text-muted-foreground">{r.date}</span>
              </div>
            </div>
          </div>
        )}
      />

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
          <div className="rounded-xl border border-border bg-card p-5">
            <SectionLabel className="mb-2">HOW THIS PRICE IS MEASURED</SectionLabel>
            <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
              Each month is the median hammer price of {car.make} {car.model} sales on Bring a
              Trailer over that month and the two before it, in US dollars. Auctions that ended
              below reserve are excluded. A month with no sales carries the last price forward.
            </p>
          </div>
        </div>
      )}

      {activeTab === 1 &&
        (salesLoading ? (
          <PanelMessage busy>Loading auction results…</PanelMessage>
        ) : salesError ? (
          <PanelMessage>Auction results are unavailable right now.</PanelMessage>
        ) : sales.length === 0 ? (
          <PanelMessage>No auction results for this model yet.</PanelMessage>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  {[
                    ["Date", "left"],
                    ["Listing", "left"],
                    ["Result", "left"],
                    ["Price", "right"],
                  ].map(([h, align]) => (
                    <th
                      key={h}
                      className={`h-10 px-4 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground ${
                        align === "right" ? "text-right" : "text-left"
                      }`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sales.map((r) => (
                  <tr key={r.id} className="border-b border-border transition-colors last:border-0 hover:bg-surface-hover">
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted-foreground">
                      {formatDate(r.soldDate)}
                    </td>
                    <td className="max-w-[360px] truncate px-4 py-3 text-foreground">
                      {r.url ? (
                        <a href={r.url} target="_blank" rel="noreferrer" className="hover:text-highlight">
                          {r.title ?? `${r.year ?? ""} ${car.make} ${car.model}`}
                        </a>
                      ) : (
                        r.title ?? `${r.year ?? ""} ${car.make} ${car.model}`
                      )}
                    </td>
                    {/* Neutral type: a missed reserve is a status, not a price move. */}
                    <td className="px-4 py-3 text-muted-foreground">
                      {r.outcome === "sold" ? "Sold" : "Bid to"}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums text-foreground">
                      {formatUsd(r.soldPrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {activeTab === 2 && (
        <div>
          <div className="grid grid-cols-3 gap-3 mb-6">
            <div className="rounded-xl border border-border bg-card p-5">
              <SectionLabel className="mb-2">Appreciation Rate</SectionLabel>
              {/* This was `+{value}%` hardcoded to `text-up`, so a declining car
                  rendered "+−16.5%" in green. */}
              <p className="text-2xl font-semibold">
                <DeltaBadge value={change1yr} showArrow={false} />
                <span className="text-sm font-normal text-muted-foreground"> / yr</span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-5">
              <SectionLabel className="mb-2">Liquidity Score</SectionLabel>
              <p className="text-2xl font-semibold text-foreground">{Math.min(9.5, Math.max(2, car.auctionVolume / 15)).toFixed(1)}<span className="text-sm font-normal text-muted-foreground"> / 10</span></p>
            </div>
            <div className="rounded-xl border border-border bg-card p-5">
              <SectionLabel className="mb-2">Buy Signal</SectionLabel>
              {/* Neutral type: a signal is an opinion, not a measured change. */}
              <p className="text-2xl font-semibold text-foreground">
                {change1yr > 10 ? "BUY" : change1yr < 0 ? "HOLD" : "NEUTRAL"}
              </p>
            </div>
          </div>
          <div className="space-y-4 text-sm text-muted-foreground leading-relaxed">
            <p>
              {car.auctionVolume} sold in the last 12 months, {car.totalSales.toLocaleString("en-US")} in
              all. The current median of {formatUsd(car.avgPrice)} is{" "}
              {Math.round((car.avgPrice / peak) * 100)}% of the five-year high of {formatUsd(peak)}.
            </p>
          </div>
        </div>
      )}

      {/* Similar Cars */}
      {similarCars.length > 0 && (
        <div className="mt-8">
          <SectionLabel className="mb-3">MORE FROM {car.make.toUpperCase()} AT A SIMILAR PRICE</SectionLabel>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
