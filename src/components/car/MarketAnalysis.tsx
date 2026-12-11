import VariantTable from "@/components/car/VariantTable";
import DeltaBadge from "@/components/shared/DeltaBadge";
import SectionLabel from "@/components/shared/SectionLabel";
import { RangeKey, changeOver, formatCount, formatUsd } from "@/lib/marketMetrics";
import type { MarketModel } from "@/lib/marketModel";

/** The car page's Market Analysis tab: variants, one-year change, recent volume and distance from the high. */
const MarketAnalysis = ({ car, models, range }: { car: MarketModel; models: MarketModel[]; range: RangeKey }) => {
  const peak = Math.max(...car.priceHistory);
  const change1yr = changeOver(car.priceHistory, 12);
  return (
    <div>
      <VariantTable car={car} models={models} range={range} className="mb-6" />
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="rounded-xl border border-border bg-card p-5">
          <SectionLabel className="mb-2">Appreciation Rate</SectionLabel>
          <p className="text-2xl font-semibold">
            <DeltaBadge value={change1yr} showArrow={false} />
            <span className="text-sm font-normal text-muted-foreground"> / yr</span>
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <SectionLabel className="mb-2">Sold · 12 mo</SectionLabel>
          <p className="text-2xl font-semibold tabular-nums text-foreground">{formatCount(car.auctionVolume)}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <SectionLabel className="mb-2">Of 5-yr high</SectionLabel>
          <p className="text-2xl font-semibold tabular-nums text-foreground">{Math.round((car.avgPrice / peak) * 100)}%</p>
        </div>
      </div>
      <div className="space-y-4 text-sm text-muted-foreground leading-relaxed">
        <p>
          {car.auctionVolume} sold in the last 12 months, {formatCount(car.totalSales)} in
          all. The current median of {formatUsd(car.avgPrice)} is{" "}
          {Math.round((car.avgPrice / peak) * 100)}% of the five-year high of {formatUsd(peak)}.
        </p>
      </div>
    </div>
  );
};

export default MarketAnalysis;
