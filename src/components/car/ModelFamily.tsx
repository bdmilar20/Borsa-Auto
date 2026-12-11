import { Link } from "react-router-dom";
import type { MarketModel, ModelFamily as Family } from "@/lib/marketModel";
import { formatUsd, formatUsdCompact, formatCount } from "@/lib/marketMetrics";
import { cn } from "@/lib/utils";

const chip = "flex items-baseline gap-2 rounded-md border px-2.5 py-1 text-xs transition-colors max-md:min-h-10 max-md:items-center";
const idle = "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground";

/**
 * The model and its variants, e.g. Aventador · SV · SVJ · Ultimae, each with its
 * current median. Make → model → variant is the tree classic-car markets use
 * (Classic.com segments a model's market by variant); BaT's own pages stop at
 * the model, so the variants come from `model_slug_rules`. Hidden when the
 * model has no variants. The chips navigate; `VariantTable` (market analysis
 * tab) compares the variants' figures side by side.
 *
 * A model with no priced row of its own (every sale filed under a variant) still
 * leads the row, without a price, and links to its page listing the variants.
 */
const ModelFamily = ({ car, family }: { car: MarketModel; family: Family | null }) => {
  if (!family || family.variants.length === 0) return null;
  const members = family.root ? [family.root, ...family.variants] : family.variants;

  return (
    <nav aria-label={`${family.name} variants`} className="mb-5 flex flex-wrap items-center gap-1.5">
      <span className="mr-1 font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">Variants · median</span>
      {!family.root && (
        <Link to={`/car/${family.id}`} title={`Every ${family.name} variant`} className={cn(chip, idle)}>
          <span>All {family.name}</span>
        </Link>
      )}
      {members.map((m) => {
        const active = m.id === car.id;
        return (
          <Link
            key={m.id}
            to={`/car/${m.id}`}
            aria-current={active ? "page" : undefined}
            title={`${m.model}: median ${formatUsd(m.avgPrice)}, ${formatCount(m.auctionVolume)} sold in 12 months`}
            className={cn(chip, active ? "border-foreground/40 bg-secondary text-foreground" : idle)}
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
