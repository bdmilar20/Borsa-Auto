import { useCollectorIndex } from "@/lib/auctionsQueries";
import { useCoverageTotals } from "@/lib/dataQualityQueries";
import { formatCount } from "@/lib/marketMetrics";
import { DATA_QUALITY_URL, DATA_SOURCE_NAME } from "../config";
import { revealClass, useReveal } from "@/hooks/use-reveal";

type Stat = { label: string; value: string };

/* Only figures the database reports: totals from the same view as the /data
   report, and the index's own latest month. A figure whose read fails is left
   out rather than shown as a placeholder; with none, the section is omitted. */
const Coverage = () => {
  const { data: index } = useCollectorIndex();
  const { data: totals } = useCoverageTotals();

  const stats = [
    totals && totals.results > 0 && {
      label: totals.firstYear ? `${DATA_SOURCE_NAME} results since ${totals.firstYear}` : `${DATA_SOURCE_NAME} results`,
      value: formatCount(totals.results),
    },
    totals && totals.priced > 0 && { label: "Sales priced", value: formatCount(totals.priced) },
    index && { label: `Models in the index · ${index.latest.label}`, value: formatCount(index.latest.constituents) },
    index && { label: "Months of index history", value: formatCount(index.points.length) },
  ].filter((s): s is Stat => Boolean(s));

  return stats.length > 0 ? <CoverageGrid stats={stats} /> : null;
};

/* Its own component so useReveal mounts with the element in place: the figures
   arrive after first render, and a hook on a section that rendered null at mount
   never starts observing, leaving the section invisible. */
const CoverageGrid = ({ stats }: { stats: Stat[] }) => {
  const { ref, visible } = useReveal<HTMLDivElement>();
  return (
    <section className="border-t border-border py-20 md:py-24">
      <div ref={ref} className={`shell ${revealClass(visible)}`}>
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <p className="section-label">Coverage</p>
          <a href={DATA_QUALITY_URL} className="label-mono inline-flex min-h-10 items-center text-foreground underline-offset-4 hover:underline">
            How each figure is counted →
          </a>
        </div>
        <dl className="mt-8 grid grid-cols-2 gap-px border border-border bg-border lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col-reverse justify-end bg-background p-6 md:p-8">
              <dt className="mt-3 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{s.label}</dt>
              <dd className="font-mono text-3xl font-medium tracking-[-0.03em] tabular-nums text-foreground md:text-4xl">{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
};

export default Coverage;
