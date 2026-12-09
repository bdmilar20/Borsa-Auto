import { Link } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import { useCollectorIndex } from "@/lib/auctionsQueries";
import { BASE_LABEL, INDEX_NAME, INDEX_PARAMS as P } from "@/lib/collectorIndex";

/**
 * Public methodology for the headline index. Every parameter quoted here is
 * read from `INDEX_PARAMS`, which mirrors the `params` CTE in
 * supabase/migrations/20261209060000_collector_car_index.sql.
 */

const H2 = ({ children }: { children: React.ReactNode }) => (
  <h2 className="mb-3 mt-10 text-base font-semibold text-foreground">{children}</h2>
);

const Para = ({ children }: { children: React.ReactNode }) => (
  <p className="mb-3 text-sm leading-relaxed text-muted-foreground">{children}</p>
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

const Methodology = () => {
  const { data: index } = useCollectorIndex();
  const latest = index?.latest;

  return (
    <AppLayout>
      <article className="max-w-[720px]">
        <p className="section-label mb-2">METHODOLOGY</p>
        <h1 className="font-display text-[32px] leading-tight text-foreground">{INDEX_NAME}</h1>
        <Para>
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

        <H2>What it measures</H2>
        <Para>
          The index tracks the typical price change of liquid collector-car models from one month
          to the next. It answers &ldquo;how much more or less did the same kinds of cars sell
          for?&rdquo; rather than &ldquo;how much money changed hands?&rdquo;, so a month in which
          more expensive cars happen to come to market does not by itself move it.
        </Para>

        <H2>Data</H2>
        <Para>
          Every completed Bring a Trailer auction, grouped by BaT&rsquo;s own model pages (for
          example Porsche 911 SC or Acura NSX). Only auctions that sold are used; the price is the
          winning bid in US dollars and excludes BaT&rsquo;s buyer&rsquo;s fee. Auctions that
          ended with the reserve not met are excluded: their final figure is a bid the seller
          refused, not a price.
        </Para>

        <H2>Construction</H2>
        <ol className="mb-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
          <li>
            <span className="text-foreground">Model price.</span> For each model and month, take
            the median sale price over the {P.windowMonths} months ending with that month. A single
            month rests on too few sales for most models; the median limits the pull of one
            exceptional car.
          </li>
          <li>
            <span className="text-foreground">Price relative.</span> A model enters a month when
            its current and prior windows each contain at least {P.minWindowSales} sales. Its
            relative is this month&rsquo;s model price divided by last month&rsquo;s. Relatives
            below {P.minRelative} or above {P.maxRelative} are discarded as likely data errors or
            abrupt changes in which cars were offered.
          </li>
          <li>
            <span className="text-foreground">Weight.</span> Each model is weighted by the number
            of its cars sold in the {P.weightMonths} months before the month being measured.
            Weights are therefore known in advance and cannot react to the month&rsquo;s own
            prices. More liquid models carry more weight because their prices are better measured.
          </li>
          <li>
            <span className="text-foreground">Monthly change.</span> The weighted geometric mean
            of the accepted relatives. If fewer than {P.minConstituents} models qualify, the
            change is set to zero and the month is flagged as unpublished.
          </li>
          <li>
            <span className="text-foreground">Chaining.</span> The index starts at {P.baseLevel}{" "}
            in {BASE_LABEL} and each month multiplies the previous level by that month&rsquo;s
            change.
          </li>
        </ol>
        <Para>
          The basket is re-formed every month from whichever models clear the thresholds. No
          threshold depends on how much data is loaded, so the method needs no adjustment as
          coverage grows.
        </Para>

        <H2>Parameters</H2>
        <table className="mb-3 w-full text-sm">
          <tbody>
            {PARAMETERS.map(([k, v]) => (
              <tr key={k} className="border-b border-border last:border-0">
                <th scope="row" className="py-2 pr-4 text-left font-normal text-muted-foreground">
                  {k}
                </th>
                <td className="py-2 text-foreground">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <H2>Why not repeat sales</H2>
        <Para>
          Repeat-sales indexes compare the same car&rsquo;s price at two dates and are the
          cleanest way to separate price change from changes in what was sold. They require
          identifying the same vehicle across auctions. The source data carries no VIN, so a
          resold car cannot be matched reliably. Chained model-level medians use every qualifying
          sale instead, at the cost of the mix-shift bias described below.
        </Para>

        <H2>Known limitations</H2>
        <ul className="mb-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
          <li>
            <span className="text-foreground">One venue.</span> Bring a Trailer is an online,
            largely US market concentrated below seven figures. Traditional auction houses, dealer
            and private sales are not included, and the top of the market is underrepresented.
          </li>
          <li>
            <span className="text-foreground">Sold cars only.</span> Excluding reserve-not-met
            results means a soft market shows up partly as fewer sales rather than lower prices,
            so the index can understate declines. Sell-through is shown separately on the
            dashboard for this reason.
          </li>
          <li>
            <span className="text-foreground">Mix shift within a model.</span> A BaT model page
            can span many years, body styles and conditions. If better or worse examples come to
            market in a given month, the model&rsquo;s median moves without any change in value.
            Mileage, condition and specification are not controlled for.
          </li>
          <li>
            <span className="text-foreground">Smoothing and lag.</span> Consecutive
            {" "}{P.windowMonths}-month windows share most of their sales, which damps noise but
            spreads a sudden move over about {P.windowMonths} months.
          </li>
          <li>
            <span className="text-foreground">Changing basket.</span> Models enter and leave as
            their sales volume crosses the thresholds. Chaining keeps that from causing jumps in
            the level, but small biases in each monthly link accumulate over long periods.
          </li>
          <li>
            <span className="text-foreground">Nominal dollars.</span> The index is not adjusted
            for inflation.
          </li>
          <li>
            <span className="text-foreground">Revisions.</span> The current month is provisional
            until it ends. History is recalculated hourly from the full sales record, so newly
            loaded past sales can revise earlier levels.
          </li>
        </ul>

        <H2>Source</H2>
        <Para>
          The index is computed in Postgres as the materialized view{" "}
          <code className="text-foreground">collector_car_index</code>, defined in{" "}
          <code className="text-foreground">supabase/migrations/20261209060000_collector_car_index.sql</code>,
          and refreshed hourly. The dashboard reads that series directly; it does no index
          arithmetic of its own.
        </Para>

        <p className="mt-10 text-xs text-muted-foreground">
          <Link to="/dashboard" className="hover:text-foreground">
            ← Back to the dashboard
          </Link>
        </p>
      </article>
    </AppLayout>
  );
};

export default Methodology;
