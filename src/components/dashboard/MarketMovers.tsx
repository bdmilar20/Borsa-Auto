import { cars } from "@/data/mockData";
import Sparkline from "@/components/shared/Sparkline";
import DeltaBadge from "@/components/shared/DeltaBadge";
import SectionLabel from "@/components/shared/SectionLabel";

const movers = cars.slice(0, 4);

const MarketMovers = () => (
  <div>
    <SectionLabel className="mb-3">MARKET MOVERS</SectionLabel>
    <div className="grid grid-cols-4 gap-3">
      {movers.map((car) => {
        const positive = car.change6mo >= 0;
        return (
          <div
            key={car.id}
            className="rounded-xl border border-border bg-card p-5 transition-colors hover:border-border-hover"
          >
            <p className="text-[15px] text-foreground mb-1">{car.make} {car.model}</p>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-2xl font-semibold text-foreground tabular-nums">
                  ${car.avgPrice.toLocaleString()}
                </p>
                <DeltaBadge value={car.change6mo} className="text-[13px]" />
              </div>
              <Sparkline data={car.priceHistory} positive={positive} width={48} height={32} />
            </div>
          </div>
        );
      })}
    </div>
  </div>
);

export default MarketMovers;
