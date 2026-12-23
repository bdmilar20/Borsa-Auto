import { type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useDocumentTitle } from "@/hooks/use-document-title";
import AppLayout from "@/components/layout/AppLayout";
import AppFooter from "@/components/layout/AppFooter";
import { Code, DefTable, DocSection, Para, Strong } from "@/components/docs/Prose";
import { Skeleton } from "@/components/ui/skeleton";
import { INDEX_PARAMS as P } from "@/lib/collectorIndex";
import {
  LATE_AFTER,
  describeRestarts,
  formatAge,
  formatEvery,
  formatShare,
  missingSources,
  ratio,
  type FunnelStage,
  type IngestAlert,
  type StageGroup,
} from "@/lib/dataQuality";
import { useDataQuality, type DataQuality as DataQualityData } from "@/lib/dataQualityQueries";
import { DATA_SOURCE_NAME } from "@/landing/config";
import { cn } from "@/lib/utils";
import { formatCount } from "@/lib/marketMetrics";


const SECTIONS = [
  { id: "freshness", title: "Freshness" },
  { id: "funnel", title: "From results to prices" },
  { id: "years", title: "Coverage by year" },
  { id: "makes", title: "Coverage by make" },
  { id: "mapping", title: "Model mapping" },
  { id: "outliers", title: "Outlier handling" },
  { id: "checks", title: "Self-checks" },
  { id: "source", title: "Source" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

const Section = ({ id, children }: { id: SectionId; children: ReactNode }) => {
  const i = SECTIONS.findIndex((s) => s.id === id);
  return (
    <DocSection id={id} n={i + 1} title={SECTIONS[i].title}>
      {children}
    </DocSection>
  );
};

const th = "px-3 py-2 text-left font-mono text-[11px] font-normal uppercase tracking-[0.08em] text-muted-foreground";
const thNum = cn(th, "text-right");
const td = "px-3 py-2.5 align-top";
const tdNum = cn(td, "text-right font-mono tabular-nums text-foreground");

const Table = ({ caption, head, children }: { caption: string; head: ReactNode; children: ReactNode }) => (
  <div className="relative mb-6 overflow-x-auto border border-border">
    <table className="w-full min-w-[520px] border-collapse text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead className="border-b border-border bg-surface">
        <tr>{head}</tr>
      </thead>
      <tbody className="[&>tr:not(:last-child)]:border-b [&>tr]:border-border">{children}</tbody>
    </table>
  </div>
);

const Bar = ({ share }: { share: number }) => (
  <div className="h-1.5 w-full bg-border" aria-hidden>
    <div className="h-full bg-muted-foreground" style={{ width: `${Math.min(100, Math.max(0, share * 100))}%` }} />
  </div>
);

const Stat = ({ label, value, note }: { label: string; value: string; note?: string }) => (
  <div className="bg-background p-5">
    <p className="section-label">{label}</p>
    <p className="hero-number mt-3">{value}</p>
    {note && <p className="mt-1 font-mono text-xs text-muted-foreground">{note}</p>}
  </div>
);

const GROUP_ORDER: StageGroup[] = ["Not a sale price", "Not a car we can place", "Not a stock example", "Priced"];

const FunnelTable = ({ stages, results }: { stages: FunnelStage[]; results: number }) => (
  <Table
    caption="Every result ingested, by the first rule that excludes it"
    head={
      <>
        <th className={th}>Stage</th>
        <th className={thNum}>Results</th>
        <th className={thNum}>Share</th>
        <th className={cn(th, "w-[22%]")}>
          <span className="sr-only">Share bar</span>
        </th>
      </>
    }
  >
    {GROUP_ORDER.flatMap((group) => {
      const rows = stages.filter((s) => s.group === group);
      const n = rows.reduce((sum, s) => sum + s.n, 0);
      return [
        <tr key={group} className="bg-surface">
          <td className={cn(td, "section-label")}>{group}</td>
          <td className={tdNum}>{formatCount(n)}</td>
          <td className={tdNum}>{formatShare(ratio(n, results))}</td>
          <td className={td} />
        </tr>,
        ...rows.map((s) => (
          <tr key={s.stage} data-stage={s.stage}>
            <td className={cn(td, "pl-6")}>
              <span className="text-foreground">{s.label}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{s.why}</span>
            </td>
            <td className={tdNum}>{formatCount(s.n)}</td>
            <td className={tdNum}>{formatShare(s.share)}</td>
            <td className={cn(td, "pt-4")}>
              <Bar share={s.share} />
            </td>
          </tr>
        )),
      ];
    })}
    <tr>
      <td className={cn(td, "text-foreground")}>All results ingested</td>
      <td className={tdNum}>{formatCount(results)}</td>
      <td className={tdNum}>{formatShare(results > 0 ? 1 : 0)}</td>
      <td className={td} />
    </tr>
  </Table>
);

const utcMinute = (d: Date) => `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;

const Watchdog = ({ alerts }: { alerts: IngestAlert[] | null }) => {
  const open = alerts?.filter((a) => a.resolvedAt === null);
  return (
    <>
      <Para>
        A check inside a job cannot notice that the job never started. A watchdog in the database
        checks every 30 minutes, opens an alert when the results ingest is 36 hours old or the live
        sync two hours old, and starts the late job again.{" "}
        {!open
          ? "Its alerts are unavailable right now."
          : open.length === 0
          ? "No ingest job is overdue."
          : `${open.map((a) => a.label).join(" and ")} ${open.length === 1 ? "is" : "are"} overdue right now.`}
      </Para>
      {alerts && alerts.length > 0 && (
        <Table
          caption="Recent watchdog alerts"
          head={
            <>
              <th className={th}>Job</th>
              <th className={th}>Opened</th>
              <th className={th}>Resolved</th>
              <th className={th}>Restarts</th>
            </>
          }
        >
          {alerts.map((a) => (
            <tr key={a.id} data-alert={a.resolvedAt ? "resolved" : "open"}>
              <td className={cn(td, "text-foreground")}>{a.label}</td>
              <td className={cn(td, "font-mono text-[13px] text-foreground")}>{utcMinute(a.openedAt)}</td>
              <td className={cn(td, "font-mono text-[13px]", a.resolvedAt ? "text-muted-foreground" : "text-foreground")}>
                {a.resolvedAt ? utcMinute(a.resolvedAt) : <Strong>Open</Strong>}
              </td>
              <td className={cn(td, "font-mono text-[13px] text-muted-foreground")}>{describeRestarts(a)}</td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
};

const Report = ({ data }: { data: DataQualityData }) => {
  const { funnel, years, makes, currencies, metrics, freshness, alerts } = data;
  const untimed = missingSources(freshness);
  const late = freshness.filter((f) => f.status !== "On time");
  const links = metrics.linksEligible + metrics.linksThin;
  const checks: [string, string, number][] = [
    [
      "Stored price flag agrees with the rules",
      "is_priced is set by a trigger when a sale is ingested and read by the car pages. Recomputed here from the predicates, for every sale that reached them.",
      funnel.pricedFlagDisagrees,
    ],
    [
      "Exclusion reasons agree with the filter",
      "The reason shown for each excluded sale comes from a second function. It must say “excluded” exactly when the index filter does.",
      funnel.reasonDisagrees,
    ],
    [
      "Stages cover every result",
      "Each result falls in exactly one stage, so the stages sum to the table’s row count.",
      funnel.unknown,
    ],
  ];

  return (
    <>
      <div className="mb-14 grid grid-cols-2 gap-px border border-border bg-border lg:grid-cols-4">
        <Stat label="Results ingested" value={formatCount(funnel.results)} note={`${DATA_SOURCE_NAME}, ${years[0]?.year ?? "—"} to date`} />
        <Stat label="Sold" value={formatCount(funnel.sold)} note={`${formatShare(ratio(funnel.sold, funnel.results))} of results`} />
        <Stat label="Priced" value={formatCount(funnel.priced)} note={`${formatShare(ratio(funnel.priced, funnel.sold))} of sold`} />
        <Stat label="In the index base" value={formatCount(funnel.indexed)} note={`${formatShare(ratio(funnel.indexed, funnel.priced))} of priced`} />
      </div>

      <Section id="freshness">
        <Para>
          When each stage of the pipeline last produced output. A stage reads{" "}
          <Strong>Late</Strong> once it is half an interval overdue ({LATE_AFTER}× its schedule),
          the convention dbt uses for source freshness.{" "}
          {freshness.length === 0
            ? "The timings are unavailable right now."
            : late.length > 0
            ? `${late.length} of ${freshness.length} stages ${late.length === 1 ? "is" : "are"} behind schedule right now.`
            : untimed.length === 0 && "Every stage is on time."}
          {freshness.length > 0 && untimed.length > 0 && ` No timing came back for: ${untimed.join(", ")}.`}
        </Para>
        <Table
          caption="Pipeline freshness"
          head={
            <>
              <th className={th}>Stage</th>
              <th className={th}>Last output</th>
              <th className={th}>Schedule</th>
              <th className={th}>Status</th>
            </>
          }
        >
          {freshness.map((f) => (
            <tr key={f.source} data-source={f.source}>
              <td className={td}>
                <span className="text-foreground">{f.label}</span>
                {f.what && <span className="mt-0.5 block text-xs text-muted-foreground">{f.what}</span>}
              </td>
              <td className={cn(td, "font-mono text-[13px] text-foreground")}>
                {formatAge(f.ageMs)}
                {f.lastAt && (
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {f.lastAt.toISOString().slice(0, 16).replace("T", " ")} UTC
                  </span>
                )}
              </td>
              <td className={cn(td, "font-mono text-[13px] text-muted-foreground")}>{formatEvery(f.expectedMs)}</td>
              <td className={cn(td, "font-mono text-[13px]", f.status === "On time" ? "text-muted-foreground" : "text-foreground")}>
                {f.status === "On time" ? "On time" : <Strong>{f.status}</Strong>}
              </td>
            </tr>
          ))}
        </Table>
        <Watchdog alerts={alerts} />
      </Section>

      <Section id="funnel">
        <Para>
          Every result {DATA_SOURCE_NAME} has reported, classified by the first rule that excludes
          it. The stages do not overlap, so they add up to the number of results ingested. Only the
          last group is priced: model pages use all of it, the index the final row.
        </Para>
        <FunnelTable stages={funnel.stages} results={funnel.results} />
        {currencies.length > 0 && (
          <Para>
            Sales in other currencies:{" "}
            {currencies.map((c, i) => (
              <span key={c.currency}>
                {i > 0 && ", "}
                <Strong>
                  {c.currency} {formatCount(c.n)}
                </Strong>
              </span>
            ))}
            . They are left out rather than converted at a rate the page would have to choose.
          </Para>
        )}
      </Section>

      <Section id="years">
        <Para>
          Results by the year the auction closed. The priced share is priced sales over cars sold;
          the rest of the sold cars are the exclusions above.
        </Para>
        <Table
          caption="Coverage by sale year"
          head={
            <>
              <th className={th}>Year</th>
              <th className={thNum}>Results</th>
              <th className={thNum}>Sold</th>
              <th className={thNum}>Priced</th>
              <th className={thNum}>Index base</th>
              <th className={thNum}>Priced share</th>
            </>
          }
        >
          {years.map((y) => (
            <tr key={y.year}>
              <td className={cn(td, "font-mono text-[13px] text-foreground")}>{y.year}</td>
              <td className={tdNum}>{formatCount(y.results)}</td>
              <td className={tdNum}>{formatCount(y.sold)}</td>
              <td className={tdNum}>{formatCount(y.priced)}</td>
              <td className={tdNum}>{formatCount(y.indexed)}</td>
              <td className={tdNum}>{formatShare(y.pricedShare)}</td>
            </tr>
          ))}
        </Table>
      </Section>

      <Section id="makes">
        <Para>
          The {makes.top.length} makes with the most priced sales, of {formatCount(makes.pricedMakes)}{" "}
          with at least one ({formatCount(makes.makes)} makes in all). Rule-matched is the share of
          priced sales whose model came from a mapping rule rather than {DATA_SOURCE_NAME}&rsquo;s own
          model page.
        </Para>
        <Table
          caption="Coverage by make"
          head={
            <>
              <th className={th}>Make</th>
              <th className={thNum}>Priced</th>
              <th className={thNum}>Of sold</th>
              <th className={thNum}>Rule-matched</th>
              <th className={thNum}>Years</th>
            </>
          }
        >
          {makes.top.map((m) => (
            <tr key={m.make}>
              <td className={cn(td, "text-foreground")}>{m.make}</td>
              <td className={tdNum}>{formatCount(m.priced)}</td>
              <td className={tdNum}>{formatShare(m.pricedShare)}</td>
              <td className={tdNum}>{formatShare(m.ruleMatchedShare)}</td>
              <td className={tdNum}>
                {m.firstYear}–{m.lastYear}
              </td>
            </tr>
          ))}
        </Table>
      </Section>

      <Section id="mapping">
        <Para>
          {DATA_SOURCE_NAME} files each car under a model page. Most pages map one to one; where a
          page lumps cars that trade as separate markets, title rules split them into models and
          variants. The rules are data, in a table, not code.
        </Para>
        <DefTable
          rows={[
            ["Mapping rules", formatCount(metrics.rules)],
            ["Models priced", formatCount(metrics.models)],
            ["Of which variants split from a parent page", formatCount(metrics.variantModels)],
            ["Priced sales on BaT's own model page", `${formatCount(makes.priced - makes.ruleMatched)} (${formatShare(1 - makes.ruleMatchedShare)})`],
            ["Priced sales placed by a rule", `${formatCount(makes.ruleMatched)} (${formatShare(makes.ruleMatchedShare)})`],
          ]}
        />
      </Section>

      <Section id="outliers">
        <Para>
          No sale is trimmed for its price alone: a model&rsquo;s price is the median of a rolling{" "}
          {P.windowMonths}-month window, so one exceptional car moves it little. The index then
          guards each month-to-month link, and these counts show how often each guard fires,
          measured with the index&rsquo;s own rules since 2020.
        </Para>
        <DefTable
          rows={[
            [
              "Model-month links with too few sales",
              `${formatCount(metrics.linksThin)} of ${formatCount(links)} (${formatShare(ratio(metrics.linksThin, links))}) · under ${P.minWindowSales} sales in a window`,
            ],
            [
              "Links dropped as outliers",
              `${formatCount(metrics.linksDropped)} of ${formatCount(metrics.linksEligible)} (${formatShare(ratio(metrics.linksDropped, metrics.linksEligible), 2)}) · relative outside ${P.minRelative}–${P.maxRelative}`,
            ],
            [
              "Months unpublished",
              `${formatCount(metrics.unpublishedMonths)} of ${formatCount(metrics.indexMonths)} · under ${P.minConstituents} models`,
            ],
            ["Largest single-model weight, any month", formatShare(metrics.maxWeightShare)],
          ]}
        />
      </Section>

      <Section id="checks">
        <Para>
          Invariants recomputed with every refresh. Each should be zero; a non-zero count means two
          definitions have drifted apart and the page says so.
        </Para>
        <Table
          caption="Self-checks"
          head={
            <>
              <th className={th}>Check</th>
              <th className={thNum}>Mismatches</th>
              <th className={th}>Result</th>
            </>
          }
        >
          {checks.map(([name, how, n]) => (
            <tr key={name}>
              <td className={td}>
                <span className="text-foreground">{name}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{how}</span>
              </td>
              <td className={tdNum}>{formatCount(n)}</td>
              <td className={cn(td, "font-mono text-[13px]")}>{n === 0 ? <span className="text-muted-foreground">Pass</span> : <Strong>Fail</Strong>}</td>
            </tr>
          ))}
        </Table>
      </Section>

      <Section id="source">
        <Para>
          The classification, coverage and outlier counts are materialized views refreshed daily
          after the results ingest
          {metrics.refreshedAt && <> (last at {metrics.refreshedAt.toISOString().slice(0, 16).replace("T", " ")} UTC)</>}
          ; freshness is read live. All of it is defined in{" "}
          <Code>supabase/migrations/20261210070000_data_quality.sql</Code>. The exclusion rules are
          the ones the prices and index use, in{" "}
          <Code>supabase/migrations/20261209170000_price_model.sql</Code>.
        </Para>
        <Link to="/methodology" className="label-mono inline-flex min-h-10 items-center text-foreground underline-offset-4 hover:underline">
          How the index works →
        </Link>
      </Section>
    </>
  );
};

const DataQuality = () => {
  const { data, isLoadingError } = useDataQuality();

  useDocumentTitle("Data quality");

  return (
    <AppLayout>
      <div className="mx-auto w-full max-w-[1100px]">
        <Link to="/dashboard" className="label-mono inline-flex min-h-10 items-center text-muted-foreground transition-colors hover:text-foreground">
          ← Back to dashboard
        </Link>

        <header className="mb-10 mt-8">
          <p className="section-label mb-3">Borsa Auto data</p>
          <h1 className="font-display text-[clamp(2rem,4vw,3rem)] leading-[1.05] text-foreground">Data quality</h1>
          <Para className="mt-5 max-w-[720px] text-base">
            What the prices and the index are built from: how many results come in, which are left
            out and why, how far back coverage goes, and whether the pipeline is running on time.
            Every figure on this page is queried from the production database.
          </Para>
        </header>

        <div className="lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-16">
          <nav aria-label="On this page" className="mb-10 hidden lg:block">
            <ol className="sticky top-24 space-y-1 border-l border-border">
              {SECTIONS.map((s, i) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="-ml-px flex gap-3 border-l border-transparent px-4 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
                    <span className="font-mono text-xs leading-5 text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="min-w-0 max-w-[760px]">
            {data ? (
              <Report data={data} />
            ) : isLoadingError ? (
              <Para>The data quality figures could not be loaded. Try again in a minute.</Para>
            ) : (
              <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading data quality">
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-64 w-full" />
                <Skeleton className="h-64 w-full" />
              </div>
            )}
          </article>
        </div>

        <AppFooter />
      </div>
    </AppLayout>
  );
};

export default DataQuality;
