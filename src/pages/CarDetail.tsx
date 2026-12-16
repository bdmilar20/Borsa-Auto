import { useParams, Link } from "react-router-dom";
import { useMemo, useState } from "react";
import { useIsWide } from "@/hooks/use-wide";
import AppLayout from "@/components/layout/AppLayout";
import SectionLabel from "@/components/shared/SectionLabel";
import DeltaBadge from "@/components/shared/DeltaBadge";
import StockChart from "@/components/charts/StockChart";
import { USD_FORMAT, modelPoints } from "@/components/charts/adapters";
import type { ChartReadout } from "@/components/charts/types";
import PanelMessage from "@/components/shared/PanelMessage";
import MakeMark from "@/components/shared/MakeMark";
import PriceModelPanel from "@/components/car/PriceModelPanel";
import ModelFamily from "@/components/car/ModelFamily";
import VariantIndex from "@/components/car/VariantIndex";
import DormantModelView from "@/components/car/DormantModelView";
import ModelPhoto from "@/components/car/ModelPhoto";
import CarStatStrip from "@/components/car/CarStatStrip";
import MarketAnalysis from "@/components/car/MarketAnalysis";
import SaleChartLegend from "@/components/car/SaleChartLegend";
import SimilarCars from "@/components/car/SimilarCars";
import ValueBandCard from "@/components/car/ValueBandCard";
import ComparableSales from "@/components/car/ComparableSales";
import MileageScatter from "@/components/car/MileageScatter";
import YearBreakdown from "@/components/car/YearBreakdown";
import { recentSales, yearBreakdown, yearBreakdownSupported } from "@/lib/comparables";
import { describe } from "@/lib/carContext";
import { useModelSalesHistory } from "@/lib/salesQueries";
import { monthlySalesCounts, salesToMarkers, summarizeSales } from "@/lib/salesStats";
import { useDormantModel, useMarketModels, useModelSales } from "@/lib/auctionsQueries";
import { familyOf, type MarketModel } from "@/lib/marketModel";
import { ChevronRight, Star } from "lucide-react";
import { toggleWatch, useWatchlist } from "@/lib/watchlist";
import { RangeKey, formatCount, formatUsd, monthsIn } from "@/lib/marketMetrics";
import { valueBand } from "@/lib/valueBand";
import { formatDay } from "@/lib/timeAxis";
import { useDocumentTitle } from "@/hooks/use-document-title";

const tabs = ["PRICE HISTORY", "COMPARABLE SALES", "PRICE DRIVERS", "MARKET ANALYSIS"];

/**
 * Resolves `/car/:make/:model` to a model, then renders it once loaded. A model
 * with no priced row of its own but with priced variants (ADR 0005) lists them
 * instead of reading "Model not found".
 */
const CarDetail = () => {
  const { make, model } = useParams();
  const id = `${make}/${model}`;
  const { data: models, isLoading, isError } = useMarketModels();
  const car = models?.find((c) => c.id === id);
  const split = !car && models ? familyOf(id, models) : null;
  // A variant can sit under another make's page (Honda NSX-R under Acura), so
  // the make shown is the one in the URL where a variant shares it.
  const splitMake = split && (split.variants.find((v) => v.id.startsWith(`${make}/`)) ?? split.variants[0]).make;
  // A model with no sale in the five-year window is left out of `models`; its
  // own row says when it last sold.
  const dormantQuery = useDormantModel(id, Boolean(models) && !car && !split);
  const dormant = dormantQuery.data ?? null;
  const loading = isLoading || dormantQuery.isLoading;
  useDocumentTitle(
    car
      ? `${car.make} ${car.model}`
      : split
        ? `${splitMake} ${split.name}`
        : dormant
          ? `${dormant.make} ${dormant.model}`
          : loading
            ? null
            : "Model not found",
  );

  if (car && models) return <CarDetailView key={car.id} car={car} models={models} />;
  if (split && splitMake) {
    return (
      <AppLayout>
        <VariantIndex family={split} make={splitMake} />
      </AppLayout>
    );
  }
  if (dormant && models) {
    return (
      <AppLayout>
        <DormantModelView model={dormant} family={dormant.parentId ? familyOf(dormant.parentId, models) : null} />
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <Link to="/dashboard" className="mb-4 inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-highlight">
        ← Back to Dashboard
      </Link>
      {loading ? (
        <PanelMessage busy>Loading model…</PanelMessage>
      ) : isError || dormantQuery.isError ? (
        <PanelMessage>Market data is unavailable right now.</PanelMessage>
      ) : (
        <h1 className="font-display text-[30px] leading-tight text-foreground">Model not found</h1>
      )}
    </AppLayout>
  );
};

const CarDetailView = ({ car, models }: { car: MarketModel; models: MarketModel[] }) => {
  const { data: sales = [], isLoading: salesLoading } = useModelSales(car.id);
  const { data: history, isLoading: historyLoading, isError: historyError } = useModelSalesHistory(car.id);
  const [range, setRange] = useState<RangeKey>("5Y");
  const [activeTab, setActiveTab] = useState(0);
  const months = monthsIn(range);
  const watchlist = useWatchlist();
  const watched = watchlist.includes(car.id);

  const points = useMemo(() => modelPoints(car), [car]);
  const band = useMemo(() => valueBand(history?.sales ?? sales), [sales, history]);

  const stats = useMemo(() => (history ? summarizeSales(history.sales) : null), [history]);
  const markers = useMemo(() => (history ? salesToMarkers(history.sales) : undefined), [history]);
  const volume = useMemo(() => (history ? monthlySalesCounts(history.sales) : undefined), [history]);
  const hasBids = Boolean(history?.sales.some((x) => x.outcome === "bid_to"));
  // Price drivers read the last two years, like the value band.
  const driverSales = useMemo(() => (history ? recentSales(history.sales) : []), [history]);
  const years = useMemo(() => yearBreakdown(driverSales), [driverSales]);

  const peak = Math.max(...car.priceHistory);

  const wide = useIsWide();
  // Make → model → variant: a variant's breadcrumb runs through its model.
  const family = useMemo(() => familyOf(car.id, models), [car.id, models]);
  const parent = family && family.id !== car.id ? family : null;
  const rightPanel = (
    <div className="space-y-6">
      {wide && <ModelPhoto slug={car.id} make={car.make} />}

      <ValueBandCard band={band} median={car.avgPrice} peak={peak} loading={salesLoading} />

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
            <Link to={`/car/${parent.id}`} className="transition-colors hover:text-foreground">{parent.name}</Link>
            <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden />
          </>
        )}
        <span aria-current="page" className="text-foreground">{car.model}</span>
      </nav>

      <ModelFamily car={car} family={family} />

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

      <SaleChartLegend hasMarkers={Boolean(markers?.length)} hasBids={hasBids} hasVolume={Boolean(volume?.length)} />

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
      {activeTab === 3 && <MarketAnalysis car={car} models={models} range={range} />}

      <SimilarCars car={car} models={models} months={months} />
      {!wide && <div className="mt-8">{rightPanel}</div>}
    </AppLayout>
  );
};

export default CarDetail;
