import { useParams, Link, useNavigate } from "react-router-dom";
import { useMemo, useState } from "react";
import { useIsWide } from "@/hooks/use-wide";
import AppLayout from "@/components/layout/AppLayout";
import SectionLabel from "@/components/shared/SectionLabel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import Sparkline from "@/components/shared/Sparkline";
import StockChart from "@/components/charts/StockChart";
import { USD_FORMAT, modelPoints } from "@/components/charts/adapters";
import type { ChartReadout } from "@/components/charts/types";
import PanelMessage from "@/components/shared/PanelMessage";
import MakeMark from "@/components/shared/MakeMark";
import ModelThumb from "@/components/shared/ModelThumb";
import StatStrip, { type StatTile } from "@/components/shared/StatStrip";
import PriceModelPanel from "@/components/car/PriceModelPanel";
import ModelFamily from "@/components/car/ModelFamily";
import ModelPhoto from "@/components/car/ModelPhoto";
import ComparableSales from "@/components/car/ComparableSales";
import MileageScatter from "@/components/car/MileageScatter";
import YearBreakdown from "@/components/car/YearBreakdown";
import VariantTable from "@/components/car/VariantTable";
import { recentSales, yearBreakdown, yearBreakdownSupported } from "@/lib/comparables";
import { describe } from "@/lib/carContext";
import { useModelSalesHistory } from "@/lib/salesQueries";
import { monthlySalesCounts, salesToMarkers, summarizeSales } from "@/lib/salesStats";
import { useMarketModels, useModelSales } from "@/lib/auctionsQueries";
import { familyRoot, quantile, type MarketModel } from "@/lib/marketModel";
import { ChevronRight, Star } from "lucide-react";
import { toggleWatch, useWatchlist } from "@/lib/watchlist";
import { RangeKey, changeOver, formatUsd, formatUsdCompact, monthsIn, toPercentChange, windowOf, formatCount } from "@/lib/marketMetrics";
import { formatDay } from "@/lib/timeAxis";

const tabs = ["PRICE HISTORY", "COMPARABLE SALES", "PRICE DRIVERS", "MARKET ANALYSIS"];

/** Sales this far back feed the value band; older prices describe a different market. */
const BAND_DAYS = 730;
/** Below this many sales a percentile band is noise. */
const MIN_BAND_SALES = 5;

/** Resolves `/car/:make/:model` to a model, then renders it once loaded. */
const CarDetail = () => {
  const { make, model } = useParams();
  const id = `${make}/${model}`;
  const { data: models, isLoading, isError } = useMarketModels();
  const car = models?.find((c) => c.id === id);

  if (car && models) return <CarDetailView key={car.id} car={car} models={models} />;

  return (
    <AppLayout>
      <Link to="/dashboard" className="mb-4 inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-highlight">
        ← Back to Dashboard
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

/**
 * Six facts above the chart, separated by 1px rules rather than cards. Tiles that
 * need individual sales (volume, lowest, top, latest) appear only once those
 * sales have loaded and contain something; none is estimated.
 */
const CarStatStrip = ({
  car,
  stats,
  loading,
}: {
  car: MarketModel;
  stats: ReturnType<typeof summarizeSales> | null;
  loading: boolean;
}) => {
  const tiles: StatTile[] = [
    { label: "Median", value: formatUsd(car.avgPrice), note: "rolling 3 months" },
    { label: "Sales · 12 mo", value: formatCount(car.auctionVolume) },
  ];
  if (loading) {
    // Placeholders for the tiles that need individual sales, so the strip keeps
    // its shape (and the chart below does not jump) when they arrive.
    for (const label of ["Volume · 12 mo", "Lowest · 12 mo", "Top · 12 mo", "Most recent"]) {
      tiles.push({ label, value: "", note: " ", loading: true });
    }
  } else if (stats && stats.count > 0) {
    tiles.push(
      { label: "Volume · 12 mo", value: formatUsdCompact(stats.dollarVolume) },
      { label: "Lowest · 12 mo", value: formatUsd(stats.lowest!.soldPrice), note: formatDay(stats.lowest!.soldDate) },
      { label: "Top · 12 mo", value: formatUsd(stats.top!.soldPrice), note: formatDay(stats.top!.soldDate) },
    );
  }
  if (!loading && stats?.mostRecent) {
    tiles.push({ label: "Most recent", value: formatUsd(stats.mostRecent.soldPrice), note: formatDay(stats.mostRecent.soldDate) });
  }
  return <StatStrip tiles={tiles} busy={loading} className="mt-5" />;
};

const ChartLegend = ({ hasMarkers, hasBids, hasVolume }: { hasMarkers: boolean; hasBids: boolean; hasVolume: boolean }) =>
  hasMarkers || hasVolume ? (
    <p className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[11px] text-muted-foreground">
      {hasMarkers && (
        <span className="inline-flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden><circle cx="5" cy="5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.25" /></svg>
          Individual sale
        </span>
      )}
      {hasMarkers && hasBids && (
        <span className="inline-flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden><path d="M5 1L9 5L5 9L1 5Z" fill="none" stroke="currentColor" strokeWidth="1.25" opacity="0.7" /></svg>
          Bid to, reserve not met
        </span>
      )}
      {hasVolume && (
        <span className="inline-flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden><rect x="2" y="3" width="6" height="7" fill="currentColor" opacity="0.4" /></svg>
          Sales per month
        </span>
      )}
    </p>
  ) : null;

const CarDetailView = ({ car, models }: { car: MarketModel; models: MarketModel[] }) => {
  const navigate = useNavigate();
  const { data: sales = [], isLoading: salesLoading } = useModelSales(car.id);
  const { data: history, isLoading: historyLoading, isError: historyError } = useModelSalesHistory(car.id);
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
    const prices = (history?.sales ?? sales)
      .filter((s) => s.outcome === "sold" && s.soldDate >= cutoff)
      .map((s) => s.soldPrice);
    if (prices.length < MIN_BAND_SALES) return null;
    const [p10, p25, p75, p90] = [0.1, 0.25, 0.75, 0.9].map((q) => quantile(prices, q));
    if (p10 == null || p25 == null || p75 == null || p90 == null) return null;
    return { count: prices.length, p10, p25, p75, p90 };
  }, [sales, history]);

  const stats = useMemo(() => (history ? summarizeSales(history.sales) : null), [history]);
  const markers = useMemo(() => (history ? salesToMarkers(history.sales) : undefined), [history]);
  const volume = useMemo(() => (history ? monthlySalesCounts(history.sales) : undefined), [history]);
  const hasBids = Boolean(history?.sales.some((x) => x.outcome === "bid_to"));
  // Price drivers read the last two years, like the value band.
  const driverSales = useMemo(() => (history ? recentSales(history.sales) : []), [history]);
  const years = useMemo(() => yearBreakdown(driverSales), [driverSales]);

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

  const wide = useIsWide();
  // Make → model → variant: a variant's breadcrumb runs through its model.
  const root = familyRoot(car, models);
  const parent = root.id === car.id ? null : root;
  const rightPanel = (
    <div className="space-y-6">
      {wide && <ModelPhoto slug={car.id} make={car.make} />}

      {/* Value band: where the current median sits inside the range buyers
          actually paid, which the header price alone does not say. */}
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

      <PriceModelPanel
        slug={car.id}
        median={car.avgPrice}
        yearMin={car.yearStart}
        yearMax={car.yearEnd}
      />

      <Link
        to={`/garage?add=${encodeURIComponent(car.id)}`}
        className="flex h-11 w-full items-center justify-center rounded-lg bg-highlight text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
      >
        Add to My Garage
      </Link>

      {/* Bound to the same store the dashboard rail reads, so starring here
          shows up there. */}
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
    </div>
  );

  return (
    <AppLayout rightPanel={wide ? rightPanel : undefined}>
      <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
        <Link to="/dashboard" className="transition-colors hover:text-foreground">Dashboard</Link>
        <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden />
        <Link to={`/brand/${encodeURIComponent(car.make)}`} className="transition-colors hover:text-foreground">{car.make}</Link>
        <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden />
        {parent && (
          <>
            <Link to={`/car/${parent.id}`} className="transition-colors hover:text-foreground">{parent.model}</Link>
            <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden />
          </>
        )}
        <span aria-current="page" className="text-foreground">{car.model}</span>
      </nav>

      <ModelFamily car={car} models={models} />

      {/* On wide screens the photo heads the right panel; narrower, it leads the page. */}
      {!wide && <ModelPhoto slug={car.id} make={car.make} className="mb-6 max-w-xl" />}

      {/* The chart owns the readout: hovering or dragging rewrites the price and
          change beside the title, and falls back to the window's close. */}
      <StockChart
        points={points}
        format={USD_FORMAT}
        range={range}
        onRangeChange={setRange}
        volume={volume}
        volumeLabel="sales"
        markers={markers}
        label={`${car.make} ${car.model} price history`}
        height="h-[300px] 2xl:h-[380px] min-[2200px]:h-[440px]"
        className="mb-3"
        header={(r: ChartReadout) => (
          <div>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
              <div className="flex min-w-0 items-start gap-4">
                <MakeMark make={car.make} size="lg" className="mt-1" />
                <div className="min-w-0">
                  <h1 className="font-display text-[26px] leading-tight text-foreground sm:text-[32px]">{car.make} {car.model}</h1>
                  <p className="text-sm text-muted-foreground">{describe(car)}</p>
                  <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                    {formatCount(car.totalSales)} sales on Bring a Trailer
                    {car.lastSaleDate && ` · last ${formatDay(car.lastSaleDate)}`}
                  </p>
                </div>
              </div>
              <div className="shrink-0 sm:text-right">
                <p className="hero-number-lg tabular-nums">{formatUsd(r.value ?? car.avgPrice)}</p>
                <div className="flex items-baseline gap-2 sm:justify-end">
                  {r.change != null && <DeltaBadge value={r.change} className="text-base" />}
                  <span className="font-mono text-xs text-muted-foreground">{r.date}</span>
                </div>
              </div>
            </div>

            <CarStatStrip car={car} stats={stats} loading={historyLoading} />

            <div className="mt-3 flex min-h-[20px] flex-wrap items-center justify-end gap-x-4 gap-y-1 font-mono text-[11px] text-muted-foreground tabular-nums">
              {r.marker && (
                <span className="text-foreground">
                  {r.marker.variant === "bid" ? "Bid to" : "Sold"} {formatUsd(r.marker.v)} · {formatDay(r.marker.t.slice(0, 10))}
                  {r.marker.label ? ` · ${r.marker.label}` : ""}
                </span>
              )}
              {historyLoading && !r.marker && (
                <span role="status" className="mr-auto animate-pulse motion-reduce:animate-none">Loading individual sales…</span>
              )}
              {r.volume != null && <span>{formatCount(r.volume)} sales that month</span>}
            </div>
          </div>
        )}
      />

      <ChartLegend hasMarkers={Boolean(markers?.length)} hasBids={hasBids} hasVolume={Boolean(volume?.length)} />

      {/* Content tabs */}
      {/* Four labels outgrow a phone, so the row scrolls rather than widening the page. */}
      <div className="mt-6 mb-6 flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]">
        {tabs.map((t, i) => (
          <button
            key={t}
            onClick={() => setActiveTab(i)}
            className={`shrink-0 whitespace-nowrap px-3 sm:px-4 py-2.5 text-xs font-medium uppercase tracking-[0.08em] transition-colors border-b-2 -mb-px ${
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
              below reserve are excluded, and so are cars that are not stock: replicas, projects,
              modified or engine-swapped cars and race cars. A month with no sales carries the last
              price forward.
            </p>
          </div>
        </div>
      )}

      {activeTab === 1 &&
        (historyLoading ? (
          <PanelMessage busy>Loading comparable sales…</PanelMessage>
        ) : historyError ? (
          <PanelMessage>Comparable sales are unavailable right now.</PanelMessage>
        ) : !history || history.sales.length === 0 ? (
          <PanelMessage>No priced results for this model in the last five years.</PanelMessage>
        ) : (
          <ComparableSales sales={history.sales} complete={history.complete} fallbackName={`${car.make} ${car.model}`} />
        ))}

      {activeTab === 2 &&
        (historyLoading ? (
          <PanelMessage busy>Loading sales…</PanelMessage>
        ) : historyError ? (
          <PanelMessage>Sales are unavailable right now.</PanelMessage>
        ) : (
          <div className="space-y-8">
            <section aria-labelledby="drivers-mileage">
              <SectionLabel id="drivers-mileage" className="mb-3">PRICE VS MILEAGE</SectionLabel>
              <MileageScatter sales={driverSales} />
            </section>
            <section aria-labelledby="drivers-year">
              <SectionLabel id="drivers-year" className="mb-3">BY MODEL YEAR · LAST TWO YEARS</SectionLabel>
              {yearBreakdownSupported(years) ? (
                <YearBreakdown rows={years} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Too few recent sales per model year to compare years.
                </p>
              )}
            </section>
          </div>
        ))}

      {activeTab === 3 && (
        <div>
          <VariantTable car={car} models={models} range={range} className="mb-6" />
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
              {/* Was a "liquidity score" from an invented formula; the count it was built on is the real figure. */}
              <SectionLabel className="mb-2">Sold · 12 mo</SectionLabel>
              <p className="text-2xl font-semibold tabular-nums text-foreground">{formatCount(car.auctionVolume)}</p>
            </div>
            <div className="rounded-xl border border-border bg-card p-5">
              {/* Was a BUY/HOLD "signal" from a one-line rule: advice the data cannot support. */}
              <SectionLabel className="mb-2">Of 5-yr high</SectionLabel>
              <p className="text-2xl font-semibold tabular-nums text-foreground">{Math.round((car.avgPrice / peak) * 100)}%</p>
            </div>
          </div>
          <div className="space-y-4 text-sm text-muted-foreground leading-relaxed">
            <p>
              {car.auctionVolume} sold in the last 12 months, {formatCount(car.totalSales)} in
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
                {/* A small thumbnail beside the title, like the lists: a full-width
                    image would leave cards without a photo mostly empty. */}
                <div className="mb-2 flex items-start gap-3">
                  <ModelThumb slug={sc.id} make={sc.make} className="w-16 shrink-0" />
                  <div className="min-w-0">
                    <p className="mb-1 text-[15px] font-medium text-foreground">{sc.make} {sc.model}</p>
                    <p className="text-xs text-muted-foreground">{sc.yearStart}–{sc.yearEnd}</p>
                  </div>
                </div>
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
      {!wide && <div className="mt-8">{rightPanel}</div>}
    </AppLayout>
  );
};

export default CarDetail;
