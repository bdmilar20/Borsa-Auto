import { Link } from "react-router-dom";
import { familyRoot, type MarketModel } from "@/lib/marketModel";
import { formatUsdCompact } from "@/lib/marketMetrics";
import { cn } from "@/lib/utils";

/**
 * The model and its variants, e.g. Aventador · SV · SVJ · Ultimae, each with its
 * current median. Make → model → variant is the tree classic-car markets use
 * (Classic.com segments a model's market by variant); BaT's own pages stop at
 * the model, so the variants come from `model_slug_rules`. Hidden when the
 * model has no variants.
 */
const ModelFamily = ({ car, models }: { car: MarketModel; models: MarketModel[] }) => {
  const root = familyRoot(car, models);
  const variants = models
    .filter((m) => m.parentId === root.id)
    .sort((a, b) => a.avgPrice - b.avgPrice);
  if (variants.length === 0) return null;

  return (
    <nav aria-label={`${root.model} variants`} className="mb-5 flex flex-wrap items-center gap-1.5">
      {[root, ...variants].map((m) => {
        const active = m.id === car.id;
        const [make, model] = m.id.split("/");
        return (
          <Link
            key={m.id}
            to={`/car/${make}/${model}`}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-baseline gap-2 rounded-md border px-2.5 py-1 text-xs transition-colors max-md:min-h-10 max-md:items-center",
              active
                ? "border-foreground/40 bg-secondary text-foreground"
                : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground",
            )}
          >
            <span>{m.model}</span>
            <span className="font-mono tabular-nums text-muted-foreground">{formatUsdCompact(m.avgPrice)}</span>
          </Link>
        );
      })}
    </nav>
  );
};

export default ModelFamily;
