import { Link } from "react-router-dom";
import QuotedDelta from "@/components/shared/QuotedDelta";
import SectionLabel from "@/components/shared/SectionLabel";
import { eraOf } from "@/lib/carContext";
import { familyOf, quotedChange, type MarketModel } from "@/lib/marketModel";
import { formatUsd, monthsIn, rangeLabel, type RangeKey, formatCount } from "@/lib/marketMetrics";
import { cn } from "@/lib/utils";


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
                    {eraOf(m).label || "—"}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium tabular-nums text-foreground">{formatUsd(m.avgPrice)}</td>
                  <td className="px-3 py-2.5 text-right">
                    <QuotedDelta value={quotedChange(m, months)} showArrow={false} />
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
