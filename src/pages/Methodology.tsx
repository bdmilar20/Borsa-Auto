import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import AppFooter from "@/components/layout/AppFooter";
import IndexStockChart from "@/components/charts/IndexStockChart";
import { useCollectorIndex } from "@/lib/auctionsQueries";
import { BASE_LABEL, INDEX_NAME, INDEX_PARAMS as P } from "@/lib/collectorIndex";
import { cn } from "@/lib/utils";

/**
 * Public methodology for the headline index. Every parameter quoted here is
 * read from `INDEX_PARAMS`, which mirrors the `params` CTE in
 * supabase/migrations/20261209030157_collector_car_index.sql.
 */

const Para = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cn("mb-4 text-[15px] leading-relaxed text-muted-foreground", className)}>{children}</p>
);

const Strong = ({ children }: { children: ReactNode }) => <span className="text-foreground">{children}</span>;

/** Definition table: label column, value column, hairline rows. */
const DefTable = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="mb-6 border border-border text-sm">
    {rows.map(([k, v]) => (
      <div key={k} className="grid grid-cols-1 gap-1 border-b border-border px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-6">
        <dt className="text-muted-foreground">{k}</dt>
        <dd className="font-mono text-[13px] text-foreground">{v}</dd>
      </div>
    ))}
  </dl>
);

const Formula = ({ children }: { children: ReactNode }) => (
  <pre className="mb-6 overflow-x-auto border border-border bg-surface px-4 py-4 font-mono text-[13px] leading-relaxed text-foreground">{children}</pre>
);

const PARAMETERS: [string, string][] = [
  ["Base", `${P.baseLevel} = ${BASE_LABEL}`],
  ["Price window", `${P.windowMonths} months, rolling`],
  ["Minimum sales per model per window", `${P.minWindowSales}, in both the current and prior window`],
  ["Minimum models per month", `${P.minConstituents}`],
  ["Accepted price relatives", `${P.minRelative} to ${P.maxRelative}`],
  ["Weight", `Sold count over the prior ${P.weightMonths} months`],
  ["Aggregation", "Weighted geometric mean, chained monthly"],
  ["Recalculation", "Hourly"],
];

const STEPS: { title: string; body: ReactNode; rows: [string, ReactNode][] }[] = [
  {
    title: "Model price",
    body: (
      <>
        For each model and month, take the median sale price over the {P.windowMonths} months
        ending with that month. A single month rests on too few sales for most models; the median
        limits the pull of one exceptional car.
      </>
    ),
    rows: [
      ["Window", `${P.windowMonths} months, rolling`],
      ["Statistic", "Median hammer price, USD"],
    ],
  },
  {
    title: "Price relative",
    body: (
      <>
        A model enters a month when its current and prior windows each contain at least{" "}
        {P.minWindowSales} sales. Its relative is this month&rsquo;s model price divided by last
        month&rsquo;s. Relatives below {P.minRelative} or above {P.maxRelative} are discarded as
        likely data errors or abrupt changes in which cars were offered.
      </>
    ),
    rows: [
      ["Minimum sales, current and prior window", `${P.minWindowSales}`],
      ["Accepted relative", `${P.minRelative} to ${P.maxRelative}`],
    ],
  },
  {
    title: "Weight",
    body: (
      <>
        Each model is weighted by the number of its cars sold in the {P.weightMonths} months before
        the month being measured. Weights are therefore known in advance and cannot react to the
        month&rsquo;s own prices. More liquid models carry more weight because their prices are
        better measured.
      </>
    ),
    rows: [
      ["Basis", "Sold count"],
      ["Lookback", `${P.weightMonths} months before the month measured`],
    ],
  },
  {
    title: "Monthly change",
    body: (
      <>
        The weighted geometric mean of the accepted relatives. If fewer than {P.minConstituents}{" "}
        models qualify, the change is set to zero and the month is flagged as unpublished.
      </>
    ),
    rows: [
      ["Aggregation", "Weighted geometric mean"],
      ["Minimum models", `${P.minConstituents}`],
      ["Below the minimum", "Change of zero; month flagged unpublished"],
    ],
  },
  {
    title: "Chaining",
    body: (
      <>
        The index starts at {P.baseLevel} in {BASE_LABEL} and each month multiplies the previous
        level by that month&rsquo;s change.
      </>
    ),
    rows: [["Base", `${P.baseLevel} = ${BASE_LABEL}`]],
  },
];

const LIMITS: [string, string][] = [
  [
    "One venue.",
    "Bring a Trailer is an online, largely US market concentrated below seven figures. Traditional auction houses, dealer and private sales are not included, and the top of the market is underrepresented.",
  ],
  [
    "Sold cars only.",
    "Excluding reserve-not-met results means a soft market shows up partly as fewer sales rather than lower prices, so the index can understate declines. Sell-through is shown separately on the dashboard for this reason.",
  ],
  [
    "Mix shift within a model.",
    "A BaT model page can span many years, body styles and conditions. If better or worse examples come to market in a given month, the model’s median moves without any change in value. The price model measures how much mileage, gearbox and model year move prices, but the index itself does not adjust for them, and condition is not in the data at all.",
  ],
  [
    "Smoothing and lag.",
    `Consecutive ${P.windowMonths}-month windows share most of their sales, which damps noise but spreads a sudden move over about ${P.windowMonths} months.`,
  ],
  [
    "Changing basket.",
    "Models enter and leave as their sales volume crosses the thresholds. Chaining keeps that from causing jumps in the level, but small biases in each monthly link accumulate over long periods.",
  ],
  ["Nominal dollars.", "The index is not adjusted for inflation."],
  [
    "Revisions.",
    "The current month is provisional until it ends. History is recalculated hourly from the full sales record, so newly loaded past sales can revise earlier levels.",
  ],
];

const TOC = [
  { id: "measures", title: "What it measures" },
  { id: "data", title: "Data" },
  { id: "construction", title: "Construction" },
  { id: "parameters", title: "Parameters" },
  { id: "repeat-sales", title: "Why not repeat sales" },
  { id: "price-model", title: "Price model" },
  { id: "limitations", title: "Known limitations" },
  { id: "source", title: "Source" },
];

const Section = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => {
  const n = String(TOC.findIndex((t) => t.id === id) + 1).padStart(2, "0");
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 border-t border-border pb-12 pt-8">
      <h2 id={`${id}-h`} className="mb-5 flex items-baseline gap-4 text-xl font-medium tracking-[-0.02em] text-foreground">
        <span className="font-mono text-xs text-muted-foreground">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
};

const useActiveSection = () => {
  const [active, setActive] = useState(TOC[0].id);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    TOC.forEach((t) => {
      const el = document.getElementById(t.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return active;
};

const Methodology = () => {
  const { data: index } = useCollectorIndex();
  const latest = index?.latest;
  const active = useActiveSection();

  useEffect(() => {
    document.title = `How the index works · ${INDEX_NAME}`;
  }, []);

  return (
    <AppLayout>
      <div className="mx-auto w-full max-w-[1100px]">
        <Link to="/dashboard" className="label-mono inline-flex min-h-10 items-center text-muted-foreground transition-colors hover:text-foreground">
          ← Back to dashboard
        </Link>

        <header className="mb-10 mt-8">
          <p className="section-label mb-3">{INDEX_NAME}</p>
          <h1 className="font-display text-[clamp(2rem,4vw,3rem)] leading-[1.05] text-foreground">How the index works</h1>
          <Para className="mt-5 max-w-[720px] text-base">
            A monthly price index for collector cars sold at auction on Bring a Trailer, in nominal
            US dollars, equal to {P.baseLevel} in {BASE_LABEL}.
            {latest && (
              <>
                {" "}The latest reading, {latest.label}
                {latest.provisional ? " (provisional)" : ""}, is {latest.level.toFixed(2)}, computed
                from {latest.constituents} models.
              </>
            )}
          </Para>
        </header>

        {index && (
          <div className="mb-14 border border-border bg-surface p-5 sm:p-6">
            <IndexStockChart index={index} size="md" rangeOptions={["1Y", "5Y", "All"]} height="h-[280px]" />
          </div>
        )}

        <div className="lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-16">
          <nav aria-label="On this page" className="mb-10 hidden lg:block">
            <ol className="sticky top-24 space-y-1 border-l border-border">
              {TOC.map((t, i) => (
                <li key={t.id}>
                  <a
                    href={`#${t.id}`}
                    aria-current={active === t.id ? "location" : undefined}
                    className={cn(
                      "-ml-px flex gap-3 border-l px-4 py-1.5 text-sm transition-colors",
                      active === t.id
                        ? "border-foreground text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span className="font-mono text-xs leading-5 text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                    {t.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="min-w-0 max-w-[720px]">
            <Section id="measures" title="What it measures">
              <Para>
                The index tracks the typical price change of liquid collector-car models from one
                month to the next. It answers &ldquo;how much more or less did the same kinds of
                cars sell for?&rdquo; rather than &ldquo;how much money changed hands?&rdquo;, so a
                month in which more expensive cars happen to come to market does not by itself move
                it.
              </Para>
            </Section>

            <Section id="data" title="Data">
              <Para>
                Every completed Bring a Trailer auction, grouped by BaT&rsquo;s own model pages (for
                example Porsche 911 SC or Acura NSX). Where a page lumps together cars that trade as
                separate markets, its sales are split by title into make, model and variant: the
                Aventador page becomes Aventador, SV, SVJ and Ultimae, and the Countach LPI 800-4 and
                Sián filed under it become models of their own. Only auctions that sold are used; the price is
                the winning bid in US dollars and excludes BaT&rsquo;s buyer&rsquo;s fee. Auctions
                that ended with the reserve not met are excluded: their final figure is a bid the
                seller refused, not a price.
              </Para>
              <Para>
                Two kinds of lot are filtered out before anything is priced. BaT files parts,
                literature, memorabilia and bare trailers under the model page they relate to, and
                on a thinly traded model one of those can become the month&rsquo;s median. It also
                sells motorcycles, boats and ATVs, which are not collector cars. Both are excluded,
                so the index prices cars and nothing else.
              </Para>
              <Para>
                Cars that are not stock examples of their model are excluded too: replicas and
                tributes, projects and non-runners, modified cars (restomods, &ldquo;-Style&rdquo;
                builds, conversions, street rods and engine swaps) and race cars. They are real
                sales, but of a different car than the model page describes. A Ferrari F430
                converted to a gated manual sells far above a stock one, and counting those would
                read as the F430 appreciating. About one sale in ten is excluded this way. Model
                prices on the dashboard and car pages use the same set.
              </Para>
            </Section>

            <Section id="construction" title="Construction">
              <Formula>
                {"I(t) = I(t−1) × exp( Σ wᵢ · ln rᵢ  /  Σ wᵢ )\n"}
                {"rᵢ = model priceᵢ(t) / model priceᵢ(t−1)\n"}
                {`wᵢ = sales of model i over the prior ${P.weightMonths} months\n`}
                {`I(${BASE_LABEL}) = ${P.baseLevel}`}
              </Formula>
              <ol className="space-y-8">
                {STEPS.map((s, i) => (
                  <li key={s.title}>
                    <h3 className="mb-2 flex items-baseline gap-3 text-base font-medium text-foreground">
                      <span className="font-mono text-xs text-muted-foreground">{i + 1}</span>
                      {s.title}
                    </h3>
                    <Para>{s.body}</Para>
                    <DefTable rows={s.rows} />
                  </li>
                ))}
              </ol>
              <Para>
                The basket is re-formed every month from whichever models clear the thresholds. No
                threshold depends on how much data is loaded, so the method needs no adjustment as
                coverage grows.
              </Para>
            </Section>

            <Section id="parameters" title="Parameters">
              <DefTable rows={PARAMETERS} />
            </Section>

            <Section id="repeat-sales" title="Why not repeat sales">
              <Para>
                Repeat-sales indexes compare the same car&rsquo;s price at two dates and are the
                cleanest way to separate price change from changes in what was sold. They require
                identifying the same vehicle across auctions. The source data carries no VIN, so a
                resold car cannot be matched reliably. Chained model-level medians use every
                qualifying sale instead, at the cost of the mix-shift bias described below.
              </Para>
            </Section>

            <Section id="price-model" title="Price model">
              <Para>
                Each car page carries a price model: how much each attribute BaT records moves a
                sale&rsquo;s price, and an estimate for one specific car. It is a hedonic
                regression, the standard way to price goods that differ car by car, fitted on every
                stock sale.
              </Para>
              <Formula>
                {"ln pᵢ = α(model, sale year) + Σ βₖ · xᵢₖ + γ(model) · ln milesᵢ + εᵢ"}
              </Formula>
              <Para>
                <Strong>Like with like.</Strong> The α term gives every model and sale year its own
                price level, so each weight compares a car only with others of the same model sold
                the same year: a manual 993 against automatic 993s, never against a Ferrari.
              </Para>
              <DefTable
                rows={[
                  ["Manual gearbox", "Title names an N-speed manual"],
                  ["No reserve", "Auction ran without a reserve"],
                  ["One owner", "1-Owner, Original-Owner, Single-Family-Owned"],
                  ["Long-term ownership", "N-Years-Owned in the title"],
                  ["Euro, JDM or RHD spec", "Market or right-hand-drive spec in the title"],
                  ["Model year", "Per year, within the model"],
                  ["Mileage", "Per model, from the odometer stated at sale"],
                ]}
              />
              <Para>
                <Strong>Mileage, per model.</Strong> Across all cars, doubling the miles goes with
                about 12% less money, but a low-mile Porsche 993 commands more of a premium than a
                low-mile pickup. Each model with enough odometer readings gets its own weight, pulled
                toward the all-cars figure in proportion to how noisy it is, so a model with a
                handful of readings borrows strength rather than quoting noise.
              </Para>
              <Para>
                <Strong>Associations, not causes.</Strong> No reserve goes with prices about a
                quarter lower because sellers keep a reserve on their best cars, not because
                dropping it costs that much. Long-owned cars sell lower because they are more often
                unrestored. Condition, colour and title status are not in BaT&rsquo;s results feed
                and are not weighed; unsold cars are not in the data. Weights are refitted daily.
              </Para>
            </Section>

            <Section id="limitations" title="Known limitations">
              <ul className="space-y-3">
                {LIMITS.map(([lead, body]) => (
                  <li key={lead} className="border-l border-border pl-4 text-[15px] leading-relaxed text-muted-foreground">
                    <Strong>{lead}</Strong> {body}
                  </li>
                ))}
              </ul>
            </Section>

            <Section id="source" title="Source">
              <Para>
                The index is computed in Postgres as the{" "}
                <code className="font-mono text-[13px] text-foreground">Market</code> segment of the
                materialized view{" "}
                <code className="font-mono text-[13px] text-foreground">collector_index_segments</code>, defined in{" "}
                <code className="break-all font-mono text-[13px] text-foreground">
                  supabase/migrations/20261209150000_index_segments.sql
                </code>
                , and refreshed hourly. The stock-only filter and the price model live in{" "}
                <code className="break-all font-mono text-[13px] text-foreground">
                  supabase/migrations/20261209170000_price_model.sql
                </code>
                . The dashboard reads those results directly; it does no index or model arithmetic
                of its own.
              </Para>
              <Link to="/dashboard" className="label-mono inline-flex min-h-10 items-center text-foreground underline-offset-4 hover:underline">
                ← Back to dashboard
              </Link>
            </Section>
          </article>
        </div>

        <AppFooter />
      </div>
    </AppLayout>
  );
};

export default Methodology;
