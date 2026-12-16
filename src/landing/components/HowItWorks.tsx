import { BASE_LABEL, INDEX_PARAMS as P } from "@/lib/collectorIndex";
import { DATA_SOURCE_NAME, METHODOLOGY_URL } from "../config";
import { revealClass, useReveal } from "@/hooks/use-reveal";

const STEPS = [
  {
    n: "1",
    title: "Collect",
    body: `Every completed ${DATA_SOURCE_NAME} auction that sold. The price is the winning bid in US dollars; reserve-not-met results are left out, because their last figure is a bid the seller refused. Lots that are not a stock car, such as parts, replicas and engine swaps, are set aside too.`,
  },
  {
    n: "2",
    title: "Price each model",
    body: `For each model and month, the median sale price over the ${P.windowMonths} months ending then. A model counts only with at least ${P.minWindowSales} sales in the window, so one exceptional car cannot move it.`,
  },
  {
    n: "3",
    title: "Chain the market",
    body: `The weighted geometric mean of each model's month-over-month change, weighted by sales over the prior ${P.weightMonths} months, chained from ${P.baseLevel} in ${BASE_LABEL}.`,
  },
];

const HowItWorks = () => {
  const { ref, visible } = useReveal<HTMLDivElement>();
  return (
    <section id="how" className="border-t border-border bg-surface py-20 md:py-28">
      <div ref={ref} className={`shell ${revealClass(visible)}`}>
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="section-label">How the index works</p>
            <h2 className="display-lg mt-4 max-w-2xl text-foreground">One number, built from real sales.</h2>
          </div>
          <a href={METHODOLOGY_URL} className="label-mono inline-flex min-h-10 items-center text-foreground underline-offset-4 hover:underline">
            Read the full methodology →
          </a>
        </div>

        <ol className="mt-14 grid gap-px border border-border bg-border md:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className="bg-background p-7 md:p-9">
              <span className="font-mono text-xs text-muted-foreground">{s.n.padStart(2, "0")}</span>
              <h3 className="mt-6 text-xl font-medium tracking-[-0.02em] text-foreground">{s.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>

        <p className="mt-6 overflow-x-auto whitespace-nowrap border border-border bg-background px-5 py-4 font-mono text-[13px] text-muted-foreground">
          <span className="text-foreground">I(t)</span> = I(t−1) × exp( Σ w·ln(r) / Σ w ) &nbsp;·&nbsp; r = model price(t) / model price(t−1)
        </p>
      </div>
    </section>
  );
};

export default HowItWorks;
