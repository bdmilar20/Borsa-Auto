import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import MakeMark from "@/components/shared/MakeMark";
import PanelMessage from "@/components/shared/PanelMessage";
import SectionLabel from "@/components/shared/SectionLabel";
import type { ModelFamily } from "@/lib/marketModel";
import { formatCount, formatUsd } from "@/lib/marketMetrics";
import { formatDay } from "@/lib/timeAxis";

/**
 * The page of a model with no priced row of its own: every sold car on its BaT
 * page was filed under a variant (ADR 0005), as with the Mercedes-Benz 300SL
 * (Gullwing and Roadster). It says there is no single price and lists the
 * variants that have one, as Classic.com's W198 page leads to its Gullwing and
 * Roadster markets. No figure here is computed for the model itself: each row
 * is the variant's own median, and its last sale date shows how current that is.
 */
const VariantIndex = ({ family, make }: { family: ModelFamily; make: string }) => {
  const { name, variants } = family;
  const years = variants.flatMap((v) => [v.yearStart, v.yearEnd]).filter((y) => y > 0);
  const span = years.length ? `${Math.min(...years)}–${Math.max(...years)}` : null;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
        <Link to="/dashboard" className="transition-colors hover:text-foreground">Dashboard</Link>
        <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden />
        <Link to={`/brand/${encodeURIComponent(make)}`} className="transition-colors hover:text-foreground">{make}</Link>
        <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden />
        <span aria-current="page" className="text-foreground">{name}</span>
      </nav>

      <div className="mb-6 flex min-w-0 items-start gap-4">
        <MakeMark make={make} size="lg" className="mt-1" />
        <div className="min-w-0">
          <h1 className="font-display text-[26px] leading-tight text-foreground sm:text-[32px]">{make} {name}</h1>
          <p className="text-sm text-muted-foreground">
            {span && `${span} · `}
            {formatCount(variants.length)} {variants.length === 1 ? "variant" : "variants"}
          </p>
        </div>
      </div>

      <PanelMessage className="mb-6 text-left sm:text-center">
        There is no single price for the {name}. Its Bring a Trailer sales are priced by variant, because
        they trade as separate markets, and no sale is left to price as the {name} as a whole.{" "}
        <Link to="/methodology#data" className="underline underline-offset-2 hover:text-highlight">How variants are split</Link>
      </PanelMessage>

      <section aria-labelledby="variant-index">
        <SectionLabel id="variant-index" className="mb-3">VARIANTS WITH PRICES</SectionLabel>
        <div className="relative overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[520px] text-sm">
            <caption className="sr-only">Variants of the {make} {name} and their current medians</caption>
            <thead>
              <tr className="border-b border-border text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                <th scope="col" className="h-10 px-3 text-left font-medium">Variant</th>
                <th scope="col" className="h-10 px-3 text-left font-medium">Years</th>
                <th scope="col" className="h-10 px-3 text-right font-medium">Median</th>
                <th scope="col" className="h-10 px-3 text-right font-medium">Last sale</th>
                <th scope="col" className="h-10 px-3 text-right font-medium">Sold · 12 mo</th>
                <th scope="col" className="h-10 px-3 text-right font-medium">All sales</th>
              </tr>
            </thead>
            <tbody>
              {variants.map((v) => (
                <tr key={v.id} className="border-b border-border last:border-0 hover:bg-surface-hover">
                  <td className="px-3 py-2.5">
                    <Link to={`/car/${v.id}`} className="text-foreground hover:text-highlight">{v.model}</Link>
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-muted-foreground">
                    {v.yearStart === v.yearEnd ? v.yearStart : `${v.yearStart}–${v.yearEnd}`}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium tabular-nums text-foreground">{formatUsd(v.avgPrice)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-muted-foreground">{formatDay(v.lastSaleDate)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{formatCount(v.auctionVolume)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{formatCount(v.totalSales)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
};

export default VariantIndex;
