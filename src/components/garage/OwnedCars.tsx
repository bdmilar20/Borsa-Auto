import { Link } from "react-router-dom";
import { Pencil, Trash2 } from "lucide-react";
import StockChart from "@/components/charts/StockChart";
import DeltaBadge from "@/components/shared/DeltaBadge";
import MakeMark from "@/components/shared/MakeMark";
import PanelMessage from "@/components/shared/PanelMessage";
import Sparkline from "@/components/shared/Sparkline";
import { describe } from "@/lib/carContext";
import { gainLoss, marketValueOf, portfolioSeries, totals, type Holding } from "@/lib/garageMath";
import { formatUsd, windowOf, type RangeKey } from "@/lib/marketMetrics";
import type { MarketModel } from "@/lib/marketModel";
import type { GarageCar } from "@/lib/preferences";
import { cn } from "@/lib/utils";
import { formatPurchaseDate, signedUsd } from "./format";

interface OwnedCarsProps {
  garage: GarageCar[];
  models: MarketModel[];
  loading: boolean;
  unavailable: boolean;
  defaultRange: RangeKey;
  onAdd: () => void;
  onEdit: (car: GarageCar) => void;
  onRemove: (car: GarageCar) => void;
}

const Stat = ({ label, children, note }: { label: string; children: React.ReactNode; note?: string }) => (
  <div className="min-w-0">
    <p className="section-label">{label}</p>
    <p className="mt-2 font-mono text-2xl tabular-nums text-foreground sm:text-[28px]">{children}</p>
    {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
  </div>
);

const iconButton =
  "p-2 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

const OwnedCars = ({ garage, models, loading, unavailable, defaultRange, onAdd, onEdit, onRemove }: OwnedCarsProps) => {
  const bySlug = new Map(models.map((m) => [m.id, m]));
  const holdings: Holding[] = garage.flatMap((car) => {
    const model = bySlug.get(car.modelSlug);
    return model && marketValueOf(model) != null ? [{ car, model }] : [];
  });

  if (garage.length === 0) {
    return (
      <div className="border border-dashed border-border px-6 py-14 text-center">
        <p className="font-display text-2xl text-foreground">Add the first car you own</p>
        <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">
          Pick its model, and add what you paid if you like. We show the model's current market median and how it has moved
          against your cost.
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="mt-6 inline-flex h-11 items-center justify-center bg-foreground px-6 font-mono text-[11px] uppercase tracking-[0.1em] text-background hover:opacity-90"
        >
          Add a car
        </button>
      </div>
    );
  }

  const sum = totals(holdings, garage);
  const compared = sum.change && sum.costedCount < garage.length ? `${sum.costedCount} of ${garage.length} cars have both prices` : undefined;
  const priced = garage.filter((car) => car.purchasePrice != null).length;
  const series = portfolioSeries(holdings);

  return (
    <div className="space-y-10">
      <section aria-labelledby="portfolio-heading" className="space-y-6">
        <h2 id="portfolio-heading" className="sr-only">
          Portfolio
        </h2>
        <div className="grid grid-cols-2 gap-6 border-y border-border py-6 lg:grid-cols-4">
          <Stat label="Cost basis" note={priced < garage.length ? `${priced} of ${garage.length} cars have a price` : undefined}>
            {priced > 0 ? formatUsd(sum.costBasis) : "—"}
          </Stat>
          <Stat
            label="Market value"
            note={
              holdings.length > 0 && holdings.length < garage.length
                ? `${holdings.length} of ${garage.length} cars have market data`
                : "Model medians, not an appraisal"
            }
          >
            {holdings.length > 0 ? formatUsd(sum.marketValue) : "—"}
          </Stat>
          <Stat label="Change vs cost" note={compared}>
            {sum.change ? (
              <span className={sum.change.amount >= 0 ? "text-up" : "text-down"}>{signedUsd(sum.change.amount)}</span>
            ) : (
              "—"
            )}
          </Stat>
          <Stat label="Change %" note={compared}>{sum.change ? <DeltaBadge value={sum.change.percent} showArrow={false} /> : "—"}</Stat>
        </div>

        {series.length >= 2 ? (
          <StockChart points={series} defaultRange={defaultRange} label="Portfolio market value" height="h-[260px] sm:h-[320px]" />
        ) : (
          <PanelMessage busy={loading}>
            {loading
              ? "Loading market data…"
              : unavailable
                ? "Market data is unavailable right now."
                : "Needs two months of sales on your models to draw the portfolio chart."}
          </PanelMessage>
        )}
        <p className="text-xs text-muted-foreground">
          Sum of each owned model's monthly median, from the purchase date when you gave one. Not an appraisal of your cars.
        </p>
      </section>

      <section aria-labelledby="cars-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="cars-heading" className="section-label">
            Owned cars
          </h2>
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex h-10 items-center justify-center border border-border px-4 font-mono text-[11px] uppercase tracking-[0.1em] text-foreground hover:border-border-hover"
          >
            Add a car
          </button>
        </div>
        <ul className="divide-y divide-border border-y border-border">
          {garage.map((car) => {
            const model = bySlug.get(car.modelSlug);
            const value = model ? marketValueOf(model) : null;
            const gl = gainLoss(car.purchasePrice, value);
            const spark = model ? windowOf(model.priceHistory, 12) : [];
            const sparkUp = spark.length > 1 ? spark[spark.length - 1] >= spark[0] : true;
            const name = model ? `${model.make} ${model.model}` : car.modelSlug;
            return (
              <li key={car.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 py-4 lg:grid-cols-[auto_minmax(0,2fr)_repeat(3,minmax(0,1fr))_80px_auto]">
                <MakeMark make={model?.make ?? car.modelSlug.split("/")[0]} />
                <div className="min-w-0">
                  {model ? (
                    <Link to={`/car/${model.id}`} className="block truncate text-sm font-medium text-foreground hover:underline">
                      {car.year ? `${car.year} ` : ""}
                      {name}
                    </Link>
                  ) : (
                    <p className="truncate text-sm text-foreground">{name}</p>
                  )}
                  <p className="truncate font-mono text-[11px] text-muted-foreground">
                    {model ? describe(model) : loading ? "Loading…" : unavailable ? "Market data is unavailable right now" : "No market data for this model"}
                  </p>
                  {car.notes && <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{car.notes}</p>}
                </div>
                <div className="col-span-3 grid grid-cols-3 gap-4 lg:contents">
                  <div className="min-w-0">
                    <p className="section-label lg:hidden">Paid</p>
                    <p className="font-mono text-sm tabular-nums text-foreground">{car.purchasePrice ? formatUsd(car.purchasePrice) : "—"}</p>
                    {car.purchaseDate && <p className="font-mono text-[11px] text-muted-foreground">{formatPurchaseDate(car.purchaseDate)}</p>}
                  </div>
                  <div className="min-w-0">
                    <p className="section-label lg:hidden">Market median</p>
                    <p className="font-mono text-sm tabular-nums text-foreground" title="Market median, not an appraisal">
                      {value != null ? formatUsd(value) : "—"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">market median, not an appraisal</p>
                  </div>
                  <div className="min-w-0">
                    <p className="section-label lg:hidden">Gain / loss</p>
                    {gl ? (
                      <>
                        <p className={cn("font-mono text-sm tabular-nums", gl.amount >= 0 ? "text-up" : "text-down")}>{signedUsd(gl.amount)}</p>
                        <DeltaBadge value={gl.percent} className="font-mono text-[11px]" />
                      </>
                    ) : (
                      <p className="font-mono text-sm text-muted-foreground">—</p>
                    )}
                  </div>
                </div>
                <div className="hidden lg:block" aria-hidden={spark.length < 2}>
                  {spark.length > 1 && <Sparkline data={spark} positive={sparkUp} width={80} height={32} />}
                </div>
                <div className="col-start-3 row-start-1 flex items-center lg:col-start-auto lg:row-start-auto">
                  <button type="button" onClick={() => onEdit(car)} aria-label={`Edit ${name}`} className={iconButton}>
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => onRemove(car)} aria-label={`Remove ${name}`} className={iconButton}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
};

export default OwnedCars;
