import { useCollectorIndex } from "@/lib/auctionsQueries";
import { BASE_LABEL } from "@/lib/collectorIndex";
import { revealClass, useReveal } from "../lib/useReveal";
import { formatCount } from "@/lib/marketMetrics";

/* Only figures the index view itself reports. If the read fails the section is
   omitted rather than shown with placeholders. */
const Coverage = () => {
  const { data: index, isError } = useCollectorIndex();
  const { ref, visible } = useReveal<HTMLDivElement>();
  if (isError || !index) return null;

  const { latest, points } = index;
  const stats = [
    { label: `Models priced · ${latest.label}`, value: formatCount(latest.constituents) },
    { label: "Sales in their windows", value: formatCount(latest.windowSales) },
    { label: "Months of history", value: formatCount(points.length) },
    { label: "Index base", value: BASE_LABEL },
  ];

  return (
    <section className="border-t border-border py-20 md:py-24">
      <div ref={ref} className={`shell ${revealClass(visible)}`}>
        <p className="section-label">Coverage</p>
        <dl className="mt-8 grid grid-cols-2 gap-px border border-border bg-border lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="bg-background p-6 md:p-8">
              <dd className="font-mono text-3xl font-medium tracking-[-0.03em] tabular-nums text-foreground md:text-4xl">{s.value}</dd>
              <dt className="mt-3 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{s.label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
};

export default Coverage;
