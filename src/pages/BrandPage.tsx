import { useParams, Link, useNavigate } from "react-router-dom";
import { useState, useMemo } from "react";
import { ChevronRight } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import SectionLabel from "@/components/shared/SectionLabel";
import QuotedDelta from "@/components/shared/QuotedDelta";
import Sparkline from "@/components/shared/Sparkline";
import MakeMark from "@/components/shared/MakeMark";
import ModelThumb from "@/components/shared/ModelThumb";
import StatStrip from "@/components/shared/StatStrip";
import StockChart from "@/components/charts/StockChart";
import { USD_FORMAT, modelPoints } from "@/components/charts/adapters";
import type { ChartSeries } from "@/components/charts/types";
import WatchStar from "@/components/shared/WatchStar";
import PanelMessage from "@/components/shared/PanelMessage";
import { useMarketModels, useTopSales } from "@/lib/auctionsQueries";
import { countryOf, eraOf, isCollectorCar, segmentOf } from "@/lib/carContext";
import { quantile, quotedChange, type MarketModel } from "@/lib/marketModel";
import { toInterests, usePreferences } from "@/lib/preferences";
import { useIsWide } from "@/hooks/use-wide";
import { rankByRelevance } from "@/lib/relevance";
import { seriesSwatch } from "@/lib/seriesPalette";
import { RangeKey, formatUsd, monthsIn, rangeLabel, toPercentChange, windowOf, formatCount } from "@/lib/marketMetrics";
import { cn } from "@/lib/utils";
import { formatMonthOf } from "@/lib/timeAxis";
import { useDocumentTitle } from "@/hooks/use-document-title";

type SortKey = "relevance" | "model" | "price" | "change" | "volume";

/** Lines on the brand chart. Past six, luminance and dash can no longer tell series apart. */
const MAX_CHART_SERIES = 6;
/** Rows before "show all"; Porsche alone has well over a hundred models. */
const MODEL_PAGE = 40;

const COLUMNS: {
  key: SortKey;
  label: string;
  align: "left" | "right";
  hide?: string;
}[] = [
  { key: "model", label: "Model", align: "left" },
  {
    key: "volume",
    label: "Sales · 12 mo",
    align: "right",
    hide: "hidden md:table-cell",
  },
  { key: "price", label: "Median", align: "right" },
  { key: "change", label: "Change", align: "right" },
];

const BrandPage = () => {
  const { make } = useParams();
  const navigate = useNavigate();
  const [range, setRange] = useState<RangeKey>("5Y");
  const [sortKey, setSortKey] = useState<SortKey>("relevance");
  const [sortDesc, setSortDesc] = useState(true);
  /**
   * Percent change or dollars.
   *
   * In dollars a $118k 911 and a $39k 944 sit in separate halves of the frame
   * and neither shape is legible; rebased to percent they can be compared, so
   * that is the default. Dollars answer a different question, hence the toggle.
   */
  const [mode, setMode] = useState<"percent" | "price">("percent");
  const months = monthsIn(range);

  const wide = useIsWide();
  const [showAll, setShowAll] = useState(false);

  const decodedMake = decodeURIComponent(make || "");
  const { data: models = [], isLoading, isError } = useMarketModels();
  const { preferences } = usePreferences();

  // A make page lists its collector cars; Honda's page leaves out the dirt bikes. A
  // make with none (Harley-Davidson, reached by direct URL) lists everything it has.
  const brandCars = useMemo(() => {
    const all = models.filter(
      (c) => c.make.toLowerCase() === decodedMake.toLowerCase(),
    );
    const cars = all.filter(isCollectorCar);
    return cars.length > 0 ? cars : all;
  }, [models, decodedMake]);
  const displayMake = brandCars[0]?.make;
  // The make as the data spells it ("Mercedes-Benz"), not the URL segment.
  useDocumentTitle(displayMake ?? (isLoading ? null : "Brand not found"));
  const { data: topSales = [], isLoading: topSalesLoading } =
    useTopSales(displayMake);

  // Default order: how liquid and recent each model is, boosted for the makes
  // and eras this user follows.
  const ranked = useMemo(
    () =>
      rankByRelevance(brandCars, toInterests(preferences), Date.now(), {
        includeNonCollector: true,
      }),
    [brandCars, preferences],
  );

  // The most-traded models: the ones whose lines rest on enough sales to mean something.
  const chartCars = useMemo(
    () =>
      [...brandCars]
        .sort((a, b) => b.auctionVolume - a.auctionVolume)
        .slice(0, MAX_CHART_SERIES),
    [brandCars],
  );

  const chartSeries = useMemo<ChartSeries[]>(
    () =>
      chartCars.map((c) => ({
        id: c.id,
        name: c.model,
        points: modelPoints(c),
      })),
    [chartCars],
  );

  // Every figure on the page answers to the range selector, so a model ranked
  // by change over five years is not silently ranked on six months.
  const changes = useMemo(
    () =>
      new Map(brandCars.map((c) => [c.id, quotedChange(c, months)])),
    [brandCars, months],
  );

  const rows = useMemo(() => {
    if (sortKey === "relevance") return ranked;
    const value: Record<
      Exclude<SortKey, "relevance">,
      (c: MarketModel) => number | string
    > = {
      model: (c) => c.model,
      price: (c) => c.avgPrice,
      // Unquoted changes sort last whichever way the column is sorted.
      change: (c) => changes.get(c.id) ?? (sortDesc ? -Infinity : Infinity),
      volume: (c) => c.auctionVolume,
    };
    const dir = sortDesc ? -1 : 1;
    return [...brandCars].sort((a, b) => {
      const x = value[sortKey](a);
      const y = value[sortKey](b);
      return (
        (typeof x === "string"
          ? x.localeCompare(y as string)
          : x - (y as number)) * dir
      );
    });
  }, [ranked, brandCars, sortKey, sortDesc, changes]);

  const sortBy = (key: SortKey) => {
    if (key === sortKey) setSortDesc((d) => !d);
    else {
      setSortKey(key);
      setSortDesc(key !== "model");
    }
  };

  if (brandCars.length === 0) {
    return (
      <AppLayout>
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-highlight transition-colors mb-4"
        >
          ← Dashboard
        </Link>
        {isLoading ? (
          <PanelMessage busy>Loading {decodedMake}…</PanelMessage>
        ) : isError ? (
          <PanelMessage>Market data is unavailable right now.</PanelMessage>
        ) : (
          <h1 className="font-display text-[30px] leading-tight text-foreground">
            Brand not found
          </h1>
        )}
      </AppLayout>
    );
  }

  const country = countryOf(displayMake);
  const sales12m = brandCars.reduce((s, c) => s + c.auctionVolume, 0);
  // Models with no sale in the last year carry a stale price; leave them out of the median.
  const liquid = brandCars.filter((c) => c.auctionVolume > 0);
  const medianOfMedians = quantile(
    (liquid.length ? liquid : brandCars).map((c) => c.avgPrice),
    0.5,
  );
  const mostTraded = chartCars[0];
  const hasTrend = chartCars.some((c) => c.priceHistory.length >= 2);

  const insightPanel = (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-5">
        <SectionLabel className="mb-3">TOP SALES · LAST 12 MONTHS</SectionLabel>
        {topSalesLoading ? (
          <p className="text-xs text-muted-foreground">Loading…</p>
        ) : topSales.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No {displayMake} sales in the last 12 months.
          </p>
        ) : (
          <div className="space-y-3">
            {topSales.map((sale) => (
              <div
                key={sale.id}
                className="border-b border-border pb-3 last:border-0 last:pb-0"
              >
                {sale.url ? (
                  <a
                    href={sale.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-medium text-foreground hover:text-highlight"
                  >
                    {sale.title ??
                      `${sale.year ?? ""} ${sale.make} ${sale.model}`}
                  </a>
                ) : (
                  <p className="text-sm font-medium text-foreground">
                    {sale.title ??
                      `${sale.year ?? ""} ${sale.make} ${sale.model}`}
                  </p>
                )}
                <div className="mt-1 flex items-center justify-between">
                  <span className="font-mono text-xs text-muted-foreground">
                    {formatMonthOf(sale.soldDate)}
                  </span>
                  <span className="font-mono text-sm font-medium tabular-nums text-foreground">
                    {formatUsd(sale.soldPrice)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <AppLayout rightPanel={wide ? insightPanel : undefined}>
      <nav
        aria-label="Breadcrumb"
        className="mb-5 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground"
      >
        <Link
          to="/dashboard"
          className="transition-colors hover:text-foreground"
        >
          Dashboard
        </Link>
        <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden />
        <span aria-current="page" className="text-foreground">
          {displayMake}
        </span>
      </nav>

      <div className="flex items-start gap-4">
        <MakeMark make={displayMake} size="lg" className="mt-1" />
        <div>
          <h1 className="font-display text-[40px] leading-tight text-foreground">
            {displayMake}
          </h1>
          {country && (
            <p className="text-sm text-muted-foreground">{country}</p>
          )}
        </div>
      </div>

      <StatStrip
        className="mb-8 mt-5"
        tiles={[
          {
            label: "Models tracked",
            value: formatCount(brandCars.length),
          },
          { label: "Sales · 12 mo", value: formatCount(sales12m) },
          {
            label: "Median of medians",
            value: medianOfMedians != null ? formatUsd(medianOfMedians) : "n/a",
            note: `across ${formatCount(liquid.length || brandCars.length)} models`,
          },
          ...(mostTraded
            ? [
                {
                  label: "Most traded",
                  value: mostTraded.model,
                  note: `${formatCount(mostTraded.auctionVolume)} sales`,
                },
              ]
            : []),
        ]}
      />

      <div className="mb-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <SectionLabel>
            {mode === "percent" ? "PRICE CHANGE" : "PRICE HISTORY"}
            {brandCars.length > chartCars.length && (
              <span className="ml-2 normal-case tracking-normal text-muted-foreground">
                · {chartCars.length} most-traded models
              </span>
            )}
          </SectionLabel>
          <div
            role="group"
            aria-label="Chart scale"
            className="flex items-center gap-0.5"
          >
            {(
              [
                ["percent", "%"],
                ["price", "$"],
              ] as ["percent" | "price", string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key)}
                aria-pressed={mode === key}
                aria-label={
                  key === "price" ? "Show prices" : "Show percent change"
                }
                className={`w-7 rounded-md py-1 max-md:h-10 max-md:w-10 font-mono text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                  mode === key
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {hasTrend ? (
          <StockChart
            series={chartSeries}
            mode={mode}
            format={USD_FORMAT}
            range={range}
            onRangeChange={setRange}
            label={`${displayMake} price history`}
            height="h-[320px] 2xl:h-[400px] min-[2200px]:h-[460px]"
          />
        ) : (
          <PanelMessage className="flex h-[320px] items-center justify-center 2xl:h-[400px] min-[2200px]:h-[460px]">
            Only one month of {displayMake} sales so far. A price chart needs at
            least two.
          </PanelMessage>
        )}
        {hasTrend && (
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
            {chartCars.map((c, i) => (
              <Link
                key={c.id}
                to={`/car/${c.id}`}
                className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground transition-colors hover:text-foreground max-md:min-h-10"
              >
                <span
                  aria-hidden
                  className="h-[2px] w-4 rounded-full"
                  style={seriesSwatch(i)}
                />
                {c.model}
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="mb-8">
        <div className="mb-3 flex items-baseline justify-between">
          <SectionLabel>MODELS</SectionLabel>
          <span className="font-mono text-[11px] text-muted-foreground">
            Change over {rangeLabel(range)}
            {sortKey === "relevance" && " · ranked by liquidity"}
          </span>
        </div>
        {/* `relative` keeps the visually hidden header inside the scroller on phones. */}
        <div className="relative overflow-x-auto">
          <table className="w-full border-t border-border text-sm">
            <thead>
              <tr className="border-b border-border">
                {COLUMNS.map((col) => {
                  const active = sortKey === col.key;
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      aria-sort={
                        active ? (sortDesc ? "descending" : "ascending") : "none"
                      }
                      className={cn(
                        "h-9 px-3 font-mono text-[11px] font-normal uppercase tracking-[0.1em]",
                        col.align === "right" ? "text-right" : "text-left",
                        col.hide,
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => sortBy(col.key)}
                        className={cn(
                          "uppercase transition-colors hover:text-foreground max-md:min-h-10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                          active ? "text-foreground" : "text-muted-foreground",
                        )}
                      >
                        {col.label}
                        {active && (
                          <span aria-hidden> {sortDesc ? "↓" : "↑"}</span>
                        )}
                      </button>
                    </th>
                  );
                })}
                <th
                  scope="col"
                  className="hidden h-9 w-24 px-3 text-right font-mono text-[11px] font-normal uppercase tracking-[0.1em] text-muted-foreground sm:table-cell"
                >
                  Trend
                </th>
                <th scope="col" className="h-9 w-8 px-1">
                  <span className="sr-only">Watch</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {(showAll ? rows : rows.slice(0, MODEL_PAGE)).map((c) => {
                const change = changes.get(c.id) ?? null;
                const era = eraOf(c).label;
                const segment = segmentOf(c);
                return (
                  <tr
                    key={c.id}
                    onClick={() => navigate(`/car/${c.id}`)}
                    className="group cursor-pointer border-b border-border transition-colors hover:bg-surface-hover"
                  >
                    <td className="px-3 py-3 md:py-2">
                      <div className="flex items-center gap-3">
                        <ModelThumb slug={c.id} make={c.make} className="w-12 shrink-0 max-sm:w-9" />
                        <div className="min-w-0">
                          <Link
                            to={`/car/${c.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="font-medium text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          >
                            {c.model}
                          </Link>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {[era, segment === "Other" ? "" : segment]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-3 py-2 text-right font-mono tabular-nums text-muted-foreground md:table-cell">
                      {formatCount(c.auctionVolume)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-medium tabular-nums text-foreground">
                      {formatUsd(c.avgPrice)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      <QuotedDelta value={change} className="text-[13px]" />
                    </td>
                    <td className="hidden px-3 py-1 sm:table-cell">
                      <div className="ml-auto w-[72px]">
                        <Sparkline
                          data={toPercentChange(windowOf(c.priceHistory, months))}
                          positive={change === null ? null : change >= 0}
                          width={72}
                          height={22}
                        />
                      </div>
                    </td>
                    <td className="px-0 py-2 text-center md:px-1">
                      <WatchStar
                        carId={c.id}
                        label={`${c.make} ${c.model}`}
                        revealOnHover
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!showAll && rows.length > MODEL_PAGE && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="mt-4 rounded-md px-2 py-1 max-md:min-h-10 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            Show all {rows.length} models
          </button>
        )}
      </div>
      {!wide && <div className="mt-8">{insightPanel}</div>}
    </AppLayout>
  );
};

export default BrandPage;
