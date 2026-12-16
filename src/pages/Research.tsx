import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { ArrowRight } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import DeltaBadge from "@/components/shared/DeltaBadge";
import PanelMessage from "@/components/shared/PanelMessage";
import SectionLabel from "@/components/shared/SectionLabel";
import StatStrip from "@/components/shared/StatStrip";
import { useIndexSegments } from "@/lib/auctionsQueries";
import { INDEX_NAME } from "@/lib/collectorIndex";
import { SEGMENTS } from "@/lib/indexSegments";
import { formatPct, formatUsd, formatCount } from "@/lib/marketMetrics";
import {
  MARKET_SCOPE,
  asOfMonth,
  briefPath,
  indexTrend,
  isIndexReliable,
  medianChange,
  monthLong,
  monthStats,
  monthsBefore,
  pointsUpTo,
  volumeChange,
  type IndexPoint,
  type ScopeStats,
} from "@/lib/researchBrief";
import { useMakeIndexes, useScopeStats, useSummaryStats } from "@/lib/researchQueries";
import { cn } from "@/lib/utils";

/** Makes shown before "Show all": the top dozen by sales cover most of the market. */
const TOP_MAKES = 12;
const ARCHIVE_MONTHS = 12;

interface Row {
  id: string;
  name: string;
  href: string;
  note?: string;
  stats: ScopeStats;
  index: IndexPoint[];
}

/**
 * One line per brief: what sold, at what price, and the index if it can be quoted.
 * The indexes load apart from the stats, so until they land the index cell says
 * it is loading rather than claiming the basket is too thin.
 */
function BriefTable({ rows, asOf, label, indexLoading }: { rows: Row[]; asOf: string; label: string; indexLoading: boolean }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[640px] border-t border-border text-sm" aria-label={label}>
        <thead>
          <tr className="border-b border-border font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
            <th className="py-2 pr-3 text-left font-normal">Brief</th>
            <th className="py-2 pr-3 text-right font-normal">Sold · 12 mo</th>
            <th className="hidden py-2 pr-3 text-right font-normal md:table-cell">vs prior</th>
            <th className="py-2 pr-3 text-right font-normal">Median</th>
            <th className="hidden py-2 pr-3 text-right font-normal sm:table-cell">Median 1Y</th>
            <th className="hidden py-2 pr-3 text-right font-normal md:table-cell">Sell-through</th>
            <th className="py-2 text-right font-normal">Index 1Y</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const { ttm, priorTtm } = r.stats;
            const vol = volumeChange(ttm, priorTtm);
            const med = medianChange(ttm, priorTtm);
            const pts = pointsUpTo(r.index, asOf);
            const trend = isIndexReliable(pts) ? indexTrend(pts) : null;
            return (
              <tr key={r.id} className="border-b border-border">
                <td className="py-2 pr-3">
                  <Link to={r.href} className="text-foreground hover:underline">
                    {r.name}
                  </Link>
                  {r.note && <span className="block text-[11px] text-muted-foreground">{r.note}</span>}
                </td>
                <td className="py-2 pr-3 text-right font-mono tabular-nums">{ttm ? formatCount(ttm.sold) : "—"}</td>
                <td className="hidden py-2 pr-3 text-right font-mono tabular-nums text-muted-foreground md:table-cell">
                  {vol != null ? formatPct(vol) : "—"}
                </td>
                <td className="py-2 pr-3 text-right font-mono tabular-nums">{ttm?.median != null ? formatUsd(ttm.median) : "—"}</td>
                <td className="hidden py-2 pr-3 text-right font-mono sm:table-cell">
                  {med != null ? <DeltaBadge value={med} showArrow={false} /> : <span className="text-muted-foreground">—</span>}
                </td>
                <td className="hidden py-2 pr-3 text-right font-mono tabular-nums text-muted-foreground md:table-cell">
                  {ttm?.sellThrough != null ? `${ttm.sellThrough.toFixed(1)}%` : "—"}
                </td>
                <td className="py-2 text-right font-mono">
                  {trend?.change1y != null ? (
                    <DeltaBadge value={trend.change1y} showArrow={false} />
                  ) : indexLoading ? (
                    <span className="inline-block h-3 w-10 animate-pulse bg-muted align-middle motion-reduce:animate-none">
                      <span className="sr-only">Loading</span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground" title="Basket too thin to quote an index">
                      <span aria-hidden>—</span>
                      <span className="sr-only">Not quoted: basket too thin</span>
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const Research = () => {
  useDocumentTitle("Research");

  const summary = useSummaryStats();
  const market = useScopeStats(MARKET_SCOPE);
  const makeIndex = useMakeIndexes();
  const segments = useIndexSegments();
  const [allMakes, setAllMakes] = useState(false);

  const asOf = summary.data ? asOfMonth(summary.data.values()) : null;

  const segmentPoints = useMemo(() => {
    const out = new Map<string, IndexPoint[]>();
    for (const s of segments.data ?? []) {
      out.set(
        s.key,
        s.points.map((p) => ({ month: p.month, level: p.level, constituents: p.constituents, published: p.published, provisional: p.provisional })),
      );
    }
    return out;
  }, [segments.data]);

  const makeRows: Row[] = useMemo(() => {
    if (!summary.data) return [];
    return [...summary.data.values()]
      .filter((s) => s.scope.kind === "make" && s.ttm)
      .sort((a, b) => (b.ttm?.sold ?? 0) - (a.ttm?.sold ?? 0))
      .map((s) => ({
        id: s.scope.key,
        name: s.scope.key,
        href: briefPath(s.scope),
        stats: s,
        index: makeIndex.data?.get(s.scope.key) ?? [],
      }));
  }, [summary.data, makeIndex.data]);

  const segmentRows: Row[] = useMemo(() => {
    if (!summary.data) return [];
    return SEGMENTS.filter((m) => m.key !== "Market").flatMap((m) => {
      const s = summary.data.get(`segment:${m.key}`);
      return s
        ? [{ id: m.key, name: m.key, href: briefPath(s.scope), note: m.basis, stats: s, index: segmentPoints.get(m.key) ?? [] }]
        : [];
    });
  }, [summary.data, segmentPoints]);

  // State of the market headline: the latest complete month against a year earlier.
  const cur = market.data && asOf ? monthStats(market.data, asOf) : null;
  const prior = market.data && asOf ? monthStats(market.data, monthsBefore(asOf, 12)) : null;
  const marketPts = asOf ? pointsUpTo(segmentPoints.get("Market") ?? [], asOf) : [];
  const marketTrend = indexTrend(marketPts);
  const soldChange = volumeChange(cur, prior);
  const medChange = medianChange(cur, prior);

  const archive = asOf ? Array.from({ length: ARCHIVE_MONTHS }, (_, i) => monthsBefore(asOf, i)) : [];
  const shownMakes = allMakes ? makeRows : makeRows.slice(0, TOP_MAKES);

  return (
    <AppLayout>
      <div className="mx-auto max-w-[1200px] space-y-10">
        <header>
          <h1 className="font-display text-3xl text-foreground sm:text-4xl">Research</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Market briefs built from every Bring a Trailer result: the index, volume and sell-through, prices, top sales
            and the models moving most. Each brief has its own link and prints cleanly. Figures refresh daily and cover
            complete months only.
          </p>
        </header>

        <section aria-labelledby="state-of-market" className="border-t border-border pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <SectionLabel id="state-of-market">State of the market</SectionLabel>
              <h2 className="mt-1 font-display text-2xl text-foreground">{asOf ? monthLong(asOf) : "Latest month"}</h2>
            </div>
            {asOf && (
              <Link
                to={briefPath(MARKET_SCOPE, asOf)}
                className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.08em] text-foreground hover:underline"
              >
                Read the brief <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            )}
          </div>
          <StatStrip
            className="mt-4 border-t border-border"
            busy={market.isLoading || segments.isLoading}
            tiles={[
              {
                label: INDEX_NAME,
                value: marketTrend ? marketTrend.level.toFixed(2) : "—",
                note: marketTrend?.change1y != null ? `1Y ${formatPct(marketTrend.change1y)}` : undefined,
                loading: segments.isLoading || summary.isLoading,
              },
              {
                label: "Cars sold",
                value: cur ? formatCount(cur.sold) : "—",
                note: soldChange != null && asOf ? `${formatPct(soldChange)} vs ${monthLong(monthsBefore(asOf, 12))}` : undefined,
                loading: market.isLoading || summary.isLoading,
              },
              {
                label: "Sell-through",
                value: cur?.sellThrough != null ? `${cur.sellThrough.toFixed(1)}%` : "—",
                note: prior?.sellThrough != null ? `${prior.sellThrough.toFixed(1)}% a year earlier` : undefined,
                loading: market.isLoading || summary.isLoading,
              },
              {
                label: "Median sale",
                value: cur?.median != null ? formatUsd(cur.median) : "—",
                note: medChange != null ? `${formatPct(medChange)} year on year` : undefined,
                loading: market.isLoading || summary.isLoading,
              },
            ]}
          />
          {/* Held open while the month loads: the links wrap to three 24px rows on a phone. */}
          {archive.length === 0 && summary.isLoading && <div className="mt-4 h-[72px] sm:h-12 lg:h-6" aria-hidden />}
          {archive.length > 0 && (
            <nav aria-label="Monthly briefs" className="mt-4 flex flex-wrap items-center gap-x-4 font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
              <span>Earlier months:</span>
              {archive.slice(1).map((m) => (
                // min-h-6: a 24px target (WCAG 2.2 2.5.8); the wrapped rows sat 21px apart.
                <Link key={m} to={briefPath(MARKET_SCOPE, m)} className="inline-flex min-h-6 items-center hover:text-foreground">
                  {new Date(`${m}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" })}
                </Link>
              ))}
            </nav>
          )}
        </section>

        <section aria-labelledby="make-briefs">
          <div className="flex items-baseline justify-between">
            <SectionLabel id="make-briefs">Makes · twelve months to {asOf ? monthLong(asOf) : "last month"}</SectionLabel>
            <span className="font-mono text-[11px] text-muted-foreground">{makeRows.length ? `${makeRows.length} makes with 100+ sales` : ""}</span>
          </div>
          {/* Loading holds the loaded height of twelve rows and the "Show all" button. */}
          <div className={cn("mt-3", summary.isLoading && "min-h-[513px]")}>
            {summary.isLoading ? (
              <PanelMessage busy>Loading briefs…</PanelMessage>
            ) : summary.isError ? (
              <PanelMessage>Briefs could not be loaded.</PanelMessage>
            ) : asOf ? (
              <BriefTable rows={shownMakes} asOf={asOf} label="Make briefs" indexLoading={makeIndex.isLoading} />
            ) : null}
            {makeRows.length > TOP_MAKES && (
              <button
                type="button"
                onClick={() => setAllMakes((v) => !v)}
                className="mt-3 font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground hover:text-foreground"
              >
                {allMakes ? `Top ${TOP_MAKES} only` : `Show all ${makeRows.length} makes`}
              </button>
            )}
          </div>
        </section>

        <section aria-labelledby="segment-briefs">
          <SectionLabel id="segment-briefs">Segments · price tiers and countries</SectionLabel>
          {/* The loaded table's height, measured at 375, 640, 768 and 1024px (notes wrap in between). */}
          <div
            className={cn(
              "mt-3",
              summary.isLoading && "min-h-[494px] sm:min-h-[534px] md:min-h-[574px] lg:min-h-[494px]",
            )}
          >
            {summary.isLoading ? (
              <PanelMessage busy>Loading briefs…</PanelMessage>
            ) : asOf ? (
              <BriefTable rows={segmentRows} asOf={asOf} label="Segment briefs" indexLoading={segments.isLoading} />
            ) : null}
          </div>
        </section>

        <p className="border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
          Stock sales of collector cars on Bring a Trailer. Index changes are quoted only where every month of the last
          year had 15 or more models qualify; a dash means the basket is too thin. Medians move with the mix of cars
          offered. Comparisons need 30 sales on each side.{" "}
          <Link to="/methodology" className="text-foreground hover:underline">Methodology</Link>
        </p>
      </div>
    </AppLayout>
  );
};

export default Research;
