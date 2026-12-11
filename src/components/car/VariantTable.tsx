import { Link } from "react-router-dom";
import DeltaBadge from "@/components/shared/DeltaBadge";
import SectionLabel from "@/components/shared/SectionLabel";
import { MIN_ENDPOINT_SALES, familyOf, type MarketModel } from "@/lib/marketModel";
import { changeOver, formatUsd, monthsIn, rangeLabel, type RangeKey, formatCount } from "@/lib/marketMetrics";
import { cn } from "@/lib/utils";

/**
 * The model and each variant side by side: years, current median, change over
 * the page's window, and how often each trades. The chips at the top of the
 * page navigate between them; this is where they are compared, the way
 * Classic.com splits a model's market by variant. Changes come from each
 * variant's own monthly series through `changeOver`, the same as every other
 * change on the page. Hidden when the model has no variants. A model with no
 * priced row of its own (every sale filed under a variant) lists its variants
 * only, and needs two of them to compare.
 */
/**
 * Quote a variant's change only when both ends of the window are real months of
 * sales resting on `MIN_ENDPOINT_SALES` each: the same endpoint guards the
 * movers list applies (`isMoverEligible`). A variant that sold a handful of
 * times would otherwise show which few cars came up, or a flat 0.0% from a
 * price carried forward.
 */
const measurable = (m: MarketModel, months: number): boolean => {
  const last = m.priceHistory.length - 1;
  const start = Math.max(0, last - months);
  if (last < 1) return false;
  if (m.observed && (!m.observed[start] || !m.observed[last])) return false;
  const sizes = m.sampleSizes;
  return !sizes || ((sizes[start] ?? 0) >= MIN_ENDPOINT_SALES && (sizes[last] ?? 0) >= MIN_ENDPOINT_SALES);
};

const VariantTable = ({
  car,
  models,
  range,
  className,
}: {
  car: MarketModel;
  models: MarketModel[];
  range: RangeKey;
  className?: string;
}) => {
  const group = familyOf(car.id, models);
  if (!group || group.variants.length === 0) return null;
  const family = group.root ? [group.root, ...group.variants] : group.variants;
  if (family.length < 2) return null;
  const months = monthsIn(range);

  return (
    <section aria-labelledby="model-family" className={className}>
      <SectionLabel id="model-family" className="mb-3">MODEL FAMILY</SectionLabel>
      <div className="relative overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[560px] text-sm">
          <caption className="sr-only">The {group.name} and its variants compared</caption>
          <thead>
            <tr className="border-b border-border text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
              <th scope="col" className="h-10 px-3 text-left font-medium">Variant</th>
              <th scope="col" className="h-10 px-3 text-left font-medium">Years</th>
              <th scope="col" className="h-10 px-3 text-right font-medium">Median</th>
              <th scope="col" className="h-10 px-3 text-right font-medium">{rangeLabel(range)}</th>
              <th scope="col" className="h-10 px-3 text-right font-medium">Sold · 12 mo</th>
              <th scope="col" className="h-10 px-3 text-right font-medium">All sales</th>
            </tr>
          </thead>
          <tbody>
            {family.map((m) => {
              const current = m.id === car.id;
              return (
                <tr
                  key={m.id}
                  aria-current={current ? "page" : undefined}
                  className={cn("border-b border-border last:border-0", current ? "bg-secondary" : "hover:bg-surface-hover")}
                >
                  <td className="px-3 py-2.5">
                    {current ? (
                      <span className="text-foreground">{m.model}</span>
                    ) : (
                      <Link to={`/car/${m.id}`} className="text-foreground hover:text-highlight">
                        {m.model}
                      </Link>
                    )}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-muted-foreground">
                    {m.yearStart === m.yearEnd ? m.yearStart : `${m.yearStart}–${m.yearEnd}`}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium tabular-nums text-foreground">{formatUsd(m.avgPrice)}</td>
                  <td className="px-3 py-2.5 text-right">
                    {measurable(m, months) ? (
                    <DeltaBadge value={changeOver(m.priceHistory, months)} showArrow={false} />
                  ) : (
                    <span className="text-muted-foreground" title={`Fewer than ${MIN_ENDPOINT_SALES} sales at one end of this window`}>
                      —
                    </span>
                  )}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{formatCount(m.auctionVolume)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{formatCount(m.totalSales)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default VariantTable;
