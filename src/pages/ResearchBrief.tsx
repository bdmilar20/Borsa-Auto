import { useEffect, useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import StockChart from "@/components/charts/StockChart";
import { INDEX_FORMAT, USD_FORMAT } from "@/components/charts/adapters";
import type { ChartPoint, ChartReadout } from "@/components/charts/types";
import DeltaBadge from "@/components/shared/DeltaBadge";
import PanelMessage from "@/components/shared/PanelMessage";
import StatStrip, { type StatTile } from "@/components/shared/StatStrip";
import {
  BriefNotes,
  MoversSection,
  PriceDistribution,
  ShareActions,
  TopSalesTable,
} from "@/components/research/BriefSections";
import { useIndexSegments } from "@/lib/auctionsQueries";
import { INDEX_NAME, BASE_LABEL } from "@/lib/collectorIndex";
import { SEGMENTS } from "@/lib/indexSegments";
import { formatPct, formatUsd, formatUsdCompact, formatCount } from "@/lib/marketMetrics";
import {
  MARKET_SCOPE,
  MIN_COMPARE_SALES,
  MIN_RELIABLE_CONSTITUENTS,
  briefMovers,
  briefPath,
  indexTrend,
  isIndexReliable,
  medianChange,
  monthLong,
  monthStats,
  monthlyVolume,
  monthsBefore,
  pointsUpTo,
  scopeSlug,
  volumeChange,
  type IndexPoint,
  type PeriodStats,
  type Scope,
} from "@/lib/researchBrief";
import { briefNarrative } from "@/lib/researchNarrative";
import {
  useMakeIndexes,
  useMoverModels,
  usePriceBands,
  useResearchTopSales,
  useScopeMembers,
  useScopeStats,
  useSummaryStats,
} from "@/lib/researchQueries";
import { isoToMs } from "@/lib/timeAxis";

/** The first month a market brief can compare with a year earlier and chart. */
const FIRST_MARKET_MONTH = "2021-01-01";

const MONTH_PARAM = /^\d{4}-(0[1-9]|1[0-2])$/;

interface ResolvedScope {
  scope: Scope;
  /** "Porsche", "Blue Chip", "the collector car market". */
  subject: string;
  title: string;
  indexName: string;
  /** One line under the title saying what the scope holds. */
  basis: string;
}

function useResolvedScope(kind?: string, slug?: string): { resolved: ResolvedScope | null; pending: boolean } {
  const summary = useSummaryStats();
  if (kind === "market") {
    return {
      pending: false,
      resolved: {
        scope: MARKET_SCOPE,
        subject: "the collector car market",
        title: "State of the market",
        indexName: INDEX_NAME,
        basis: "Every collector car sold on Bring a Trailer.",
      },
    };
  }
  if (kind === "segment") {
    const meta = SEGMENTS.find((s) => s.key !== "Market" && scopeSlug(s.key) === slug);
    return {
      pending: false,
      resolved: meta
        ? {
            scope: { kind: "segment", key: meta.key },
            subject: meta.key,
            title: `${meta.key} market brief`,
            indexName: meta.name,
            basis: meta.basis,
          }
        : null,
    };
  }
  if (kind === "make") {
    const match = summary.data
      ? [...summary.data.values()].find((s) => s.scope.kind === "make" && scopeSlug(s.scope.key) === slug)
      : undefined;
    return {
      pending: summary.isLoading,
      resolved: match
        ? {
            scope: match.scope,
            subject: match.scope.key,
            title: `${match.scope.key} market brief`,
            indexName: `Borsa ${match.scope.key} Index`,
            basis: `Every ${match.scope.key} model sold on Bring a Trailer.`,
          }
        : null,
    };
  }
  return { resolved: null, pending: false };
}

const count = (n: number) => formatCount(n);
const share = (v: number | null) => (v == null ? "—" : `${v.toFixed(1)}%`);

const ResearchBrief = () => {
  const { kind, slug } = useParams();
  const { resolved, pending } = useResolvedScope(kind, slug);
  const scope = resolved?.scope ?? null;
  const isMonthly = scope?.kind === "market";

  const stats = useScopeStats(scope);
  const latest = stats.data?.ttm?.end ?? null;

  // The market brief is per month; `latest` and a missing month both mean the
  // latest complete month. A month outside the data reads as not found.
  const requested = isMonthly && slug && MONTH_PARAM.test(slug) ? `${slug}-01` : null;
  const asOf = isMonthly ? (requested ?? latest) : latest;
  const monthOutOfRange = Boolean(
    isMonthly && latest && requested && (requested > latest || requested < FIRST_MARKET_MONTH),
  );
  const badMonthParam = isMonthly && slug && slug !== "latest" && !MONTH_PARAM.test(slug);

  // Index: makes from research_make_index; segments and the market from the
  // published index family, so a brief and the dashboard quote one number.
  const makeIndex = useMakeIndexes(scope?.kind === "make" ? [scope.key] : []);
  const segments = useIndexSegments();
  const indexPoints: IndexPoint[] = useMemo(() => {
    if (!scope) return [];
    if (scope.kind === "make") return makeIndex.data?.get(scope.key) ?? [];
    const key = scope.kind === "market" ? "Market" : scope.key;
    const seg = segments.data?.find((s) => s.key === key);
    return (seg?.points ?? []).map((p) => ({
      month: p.month,
      level: p.level,
      constituents: p.constituents,
      published: p.published,
      provisional: p.provisional,
    }));
  }, [scope, makeIndex.data, segments.data]);
  const indexLoading = scope?.kind === "make" ? makeIndex.isLoading : segments.isLoading;

  const pts = useMemo(() => (asOf ? pointsUpTo(indexPoints, asOf) : []), [indexPoints, asOf]);
  const reliable = isIndexReliable(pts);
  const trend = indexTrend(pts);

  const periodMonth = isMonthly && asOf ? asOf : undefined;
  const top = useResearchTopSales(scope, periodMonth);
  const bands = usePriceBands(scope, periodMonth);

  const cur: PeriodStats | null = !stats.data || !asOf ? null : isMonthly ? monthStats(stats.data, asOf) : stats.data.ttm;
  const prior: PeriodStats | null =
    !stats.data || !asOf ? null : isMonthly ? monthStats(stats.data, monthsBefore(asOf, 12)) : stats.data.priorTtm;
  const soldChange = volumeChange(cur, prior);
  const medChange = medianChange(cur, prior);

  // Movers: the dashboard's eligibility rules over the models in scope, with
  // histories cut at the brief's month.
  const models = useMoverModels(scope);
  const members = useScopeMembers(scope);
  // Twelve months for every brief. Three was tried for the monthly brief and
  // surfaced noise: five-sale endpoints three months apart made a 4Runner "+108%".
  const moverMonths = 12;
  const movers = useMemo(() => {
    if (!scope || !asOf || !models.data) return { gainers: [], losers: [] };
    const inScope =
      scope.kind === "make"
        ? models.data.filter((m) => m.make === scope.key)
        : scope.kind === "segment"
          ? members.data
            ? models.data.filter((m) => members.data.has(m.id))
            : []
          : models.data;
    return briefMovers(inScope, asOf, moverMonths);
  }, [scope, asOf, models.data, members.data, moverMonths]);
  const moversLoading = models.isLoading || (scope?.kind === "segment" && members.isLoading);

  const asOfLabel = asOf ? monthLong(asOf) : "";
  const priorLabel = asOf ? monthLong(monthsBefore(asOf, 12)) : "";

  const narrative = useMemo(() => {
    if (!resolved || !cur || !asOf) return [];
    return briefNarrative({
      subject: resolved.subject,
      period: isMonthly ? "month" : "ttm",
      asOfLabel,
      priorLabel,
      // The "too few models" sentence is about a make's or segment's basket; the
      // market's index always clears it in practice, so it is never said of the market.
      index:
        trend && !indexLoading && (reliable || resolved.scope.kind !== "market")
          ? { name: resolved.indexName, reliable, level: trend.level, change1y: trend.change1y, change5y: trend.change5y }
          : null,
      sold: cur.sold,
      soldChange,
      sellThrough: cur.sellThrough,
      priorSellThrough: prior?.sellThrough ?? null,
      median: cur.median,
      medianChange: medChange,
      topSale: top.data?.[0] ? { name: top.data[0].name, price: top.data[0].price } : null,
      gainer: movers.gainers[0] ? { name: `${movers.gainers[0].model.make} ${movers.gainers[0].model.model}`, change: movers.gainers[0].change } : null,
      loser: movers.losers[0] ? { name: `${movers.losers[0].model.make} ${movers.losers[0].model.model}`, change: movers.losers[0].change } : null,
      moverWindow: isMonthly ? `the year to ${asOfLabel}` : "the year",
    });
  }, [resolved, cur, prior, asOf, asOfLabel, priorLabel, isMonthly, trend, reliable, indexLoading, soldChange, medChange, top.data, movers]);

  // Chart: the index when it can be quoted, otherwise the monthly median with a
  // label that says so. Volume bars underneath either way.
  const volume = useMemo(() => (stats.data && asOf ? monthlyVolume(stats.data, asOf) : []), [stats.data, asOf]);
  const chartPoints: ChartPoint[] = useMemo(() => {
    if (reliable) return pts.map((p) => ({ t: p.month, v: p.level }));
    return (stats.data?.months ?? [])
      .filter((m) => asOf && m.start <= asOf && m.median != null)
      .map((m) => ({ t: m.start, v: m.median as number }));
  }, [reliable, pts, stats.data, asOf]);
  const byMs = useMemo(() => new Map(pts.map((p) => [isoToMs(p.month), p])), [pts]);

  const loading = pending || stats.isLoading;

  useEffect(() => {
    document.title = resolved
      ? `${resolved.title}${asOfLabel ? ` · ${asOfLabel}` : ""} · Borsa Auto`
      : "Research · Borsa Auto";
  }, [resolved, asOfLabel]);

  if (!loading && (!resolved || badMonthParam || monthOutOfRange || (stats.isSuccess && !stats.data))) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-3xl">
          <h1 className="font-display text-2xl text-foreground">No brief here</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {monthOutOfRange
              ? `Monthly briefs run from ${monthLong(FIRST_MARKET_MONTH)} to ${latest ? monthLong(latest) : "last month"}.`
              : "Briefs cover makes with 100 or more sales in the last twelve months, the index segments, and the market by month."}
          </p>
          <Link to="/research" className="mt-4 inline-block font-mono text-xs uppercase tracking-[0.08em] text-foreground hover:underline">
            All briefs
          </Link>
        </div>
      </AppLayout>
    );
  }

  const tiles: StatTile[] = [
    {
      label: "Index",
      value: !trend ? "—" : reliable ? trend.level.toFixed(2) : "Not quoted",
      note: !trend
        ? undefined
        : reliable
          ? [trend.change1y != null && `1Y ${formatPct(trend.change1y)}`, trend.change5y != null && `5Y ${formatPct(trend.change5y)}`]
              .filter(Boolean)
              .join(" · ")
          : `basket under ${MIN_RELIABLE_CONSTITUENTS} models`,
      loading: indexLoading || loading,
    },
    {
      label: isMonthly ? "Cars sold" : "Cars sold · 12 mo",
      value: cur ? count(cur.sold) : "—",
      note: soldChange != null ? `${formatPct(soldChange)} YoY` : `under ${MIN_COMPARE_SALES} to compare`,
      loading,
    },
    {
      label: "Sell-through",
      value: share(cur?.sellThrough ?? null),
      note: prior?.sellThrough != null && soldChange != null ? `${share(prior.sellThrough)} a year ago` : undefined,
      loading,
    },
    {
      label: "Median sale",
      value: cur?.median != null ? formatUsd(cur.median) : "—",
      note: medChange != null ? `${formatPct(medChange)} YoY` : undefined,
      loading,
    },
    {
      label: "Sold value",
      value: cur ? formatUsdCompact(cur.soldUsd) : "—",
      note: cur ? `${count(cur.models)} models` : undefined,
      loading,
    },
  ];

  const header = (r: ChartReadout) => {
    const p = reliable && r.t != null ? byMs.get(r.t) : null;
    return (
      <div>
        <p className="section-label">{reliable ? resolved?.indexName : "Median sale price by month"}</p>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span className="font-mono text-3xl font-medium tabular-nums tracking-[-0.03em] text-foreground">
            {r.value == null ? "—" : reliable ? r.value.toFixed(2) : formatUsd(r.value)}
          </span>
          {r.change != null && <DeltaBadge value={r.change} className="font-mono text-sm" />}
          <span className="font-mono text-xs text-muted-foreground">{r.date}</span>
        </div>
        <p className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground">
          {reliable
            ? `${(p ?? pts[pts.length - 1])?.constituents ?? 0} models · 100 = ${BASE_LABEL}`
            : "Not mix-adjusted: moves with which cars came to market"}
          {r.volume != null && ` · ${count(r.volume)} sold`}
        </p>
      </div>
    );
  };

  const prevMonth = asOf ? monthsBefore(asOf, 1) : null;
  const nextMonth = asOf ? monthsBefore(asOf, -1) : null;

  const notes: [string, string][] = [
    [
      "Source",
      "Bring a Trailer results: sold cars and reserve-not-met high bids on vehicle lots of collector cars. Replicas, projects, race cars and titles that name a modification are left out, as on every Borsa price. Rebuilds sold as their own model (a Singer 911) are kept.",
    ],
    [
      "Sell-through",
      "Cars sold as a share of cars that sold or ended below their reserve. Withdrawn lots are not in the data.",
    ],
    [
      "Median and top sales",
      "Hammer prices in US dollars. A median moves with the mix of cars offered; the index does not.",
    ],
    [
      "Index",
      `Chained from each model's rolling three-month median, weighted by sales, 100 = ${BASE_LABEL} (see Methodology). Quoted only when every month of the last year had ${MIN_RELIABLE_CONSTITUENTS} or more models qualify: thinner chained baskets drift.`,
    ],
    [
      "Comparisons",
      `Against the same period a year earlier, and only when both periods hold ${MIN_COMPARE_SALES} or more sales.`,
    ],
    [
      "Updated",
      "Daily at 04:40 UTC. Briefs report complete months only, so the current month never appears.",
    ],
  ];

  return (
    <AppLayout>
      <article className="mx-auto max-w-[1200px] space-y-8 print:max-w-none print:space-y-6">
        <header className="space-y-4">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
            <Link to="/research" className="hover:text-foreground">Research</Link>
            <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden />
            <span>{scope?.kind === "make" ? "Makes" : scope?.kind === "segment" ? "Segments" : "State of the market"}</span>
            {scope?.kind === "make" && (
              <>
                <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden />
                <Link to={`/brand/${encodeURIComponent(scope.key)}`} className="hover:text-foreground">{scope.key}</Link>
              </>
            )}
          </nav>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl text-foreground sm:text-4xl">{resolved?.title ?? "Research brief"}</h1>
              <p className="mt-2 font-mono text-xs uppercase tracking-[0.08em] text-muted-foreground">
                {asOf ? (isMonthly ? asOfLabel : `Twelve months to ${asOfLabel}`) : "Loading…"}
                {" · "}Bring a Trailer · stock sales
              </p>
              {/* Always rendered, so the line is there before the scope resolves. */}
              <p className="mt-1 min-h-4 text-xs text-muted-foreground">{resolved?.basis}</p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <ShareActions />
              {isMonthly && asOf && latest && (
                <nav aria-label="Other months" className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground print:hidden">
                  {prevMonth && prevMonth >= FIRST_MARKET_MONTH ? (
                    <Link to={briefPath(MARKET_SCOPE, prevMonth)} className="flex items-center gap-1 hover:text-foreground">
                      <ChevronLeft className="h-3 w-3" aria-hidden />
                      {monthLong(prevMonth)}
                    </Link>
                  ) : null}
                  {nextMonth && nextMonth <= latest ? (
                    <Link to={briefPath(MARKET_SCOPE, nextMonth)} className="flex items-center gap-1 hover:text-foreground">
                      {monthLong(nextMonth)}
                      <ChevronRight className="h-3 w-3" aria-hidden />
                    </Link>
                  ) : null}
                </nav>
              )}
            </div>
          </div>
        </header>

        <section aria-label="Summary" className="max-w-3xl">
          {/* Held until every input is in, so the summary never grows a sentence in front of the reader. */}
          {loading || indexLoading || top.isLoading || moversLoading || narrative.length === 0 ? (
            // A typical summary's height (it varies with its length), measured at 375, 640 and 768px.
            <div className="min-h-[312px] space-y-2 sm:min-h-[196px] md:min-h-[168px]" aria-busy>
              <span className="block h-4 w-full animate-pulse bg-muted motion-reduce:animate-none" />
              <span className="block h-4 w-4/5 animate-pulse bg-muted motion-reduce:animate-none" />
            </div>
          ) : (
            <p data-testid="brief-narrative" className="text-base leading-relaxed text-highlight sm:text-lg">
              {narrative.join(" ")}
            </p>
          )}
        </section>

        <StatStrip tiles={tiles} busy={loading} className="border-t border-border" />

        <section aria-label="Chart" className="print:break-inside-avoid">
          {loading || (reliable ? false : stats.isLoading) ? (
            // The loaded chart's height with its header, measured at 375, 640 and 768px.
            <PanelMessage busy className="flex min-h-[401px] items-center justify-center sm:min-h-[461px] md:min-h-[445px]">
              Loading the chart…
            </PanelMessage>
          ) : (
            <StockChart
              points={chartPoints}
              format={reliable ? INDEX_FORMAT : USD_FORMAT}
              header={header}
              volume={volume}
              volumeLabel="sold"
              rangeOptions={["1Y", "5Y", "All"]}
              defaultRange="5Y"
              label={reliable ? resolved?.indexName : "Median sale price by month"}
              height="h-[260px] sm:h-[320px]"
            />
          )}
        </section>

        <div className="grid gap-8 lg:grid-cols-2 print:grid-cols-2">
          <TopSalesTable sales={top.data} loading={top.isLoading} />
          <PriceDistribution counts={bands.data} loading={bands.isLoading} />
        </div>

        <MoversSection
          gainers={movers.gainers}
          losers={movers.losers}
          windowLabel="12 months"
          loading={moversLoading}
          className="print:break-inside-avoid"
        />

        <BriefNotes notes={notes} />
        <p className="font-mono text-[11px] text-muted-foreground">
          <Link to="/methodology" className="hover:text-foreground">Methodology</Link>
          {" · "}
          <Link to="/research" className="hover:text-foreground">All briefs</Link>
        </p>
      </article>
    </AppLayout>
  );
};

export default ResearchBrief;
