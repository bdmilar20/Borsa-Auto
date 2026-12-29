import MakeMark from "@/components/shared/MakeMark";
import QuotedDelta from "@/components/shared/QuotedDelta";
import { Checkbox } from "@/components/ui/checkbox";
import { describe } from "@/lib/carContext";
import { decodeOwned } from "@/lib/garageMath";
import { formatUsd } from "@/lib/marketMetrics";
import { quotedChange, type MarketModel } from "@/lib/marketModel";
import type { Answers } from "./answers";

interface ReadyScreenProps {
  starter: MarketModel[];
  selected: string[];
  onToggle: (id: string) => void;
  answers: Answers;
  models: MarketModel[];
  loading: boolean;
  unavailable: boolean;
}

const ReadyScreen = ({ starter, selected, onToggle, answers, models, loading, unavailable }: ReadyScreenProps) => {
  const bySlug = new Map(models.map((m) => [m.id, m]));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-16">
      <section aria-labelledby="starter-heading">
        <h2 id="starter-heading" className="section-label mb-3">
          Your watchlist
        </h2>
        {loading ? (
          <p role="status" className="text-sm text-muted-foreground">
            Building your watchlist…
          </p>
        ) : unavailable ? (
          <p role="status" className="text-sm text-muted-foreground">
            Market data is unavailable right now. You can add cars to your watchlist from any car page.
          </p>
        ) : starter.length === 0 ? (
          <p className="text-sm text-muted-foreground">No models to suggest yet. You can add cars to your watchlist from any car page.</p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {starter.map((m) => {
              const checked = selected.includes(m.id);
              const id = `starter-${m.id.replace(/[^a-z0-9]/gi, "-")}`;
              return (
                <li key={m.id}>
                  <label htmlFor={id} className="flex cursor-pointer items-center gap-3 py-3">
                    <Checkbox id={id} checked={checked} onCheckedChange={() => onToggle(m.id)} className="rounded-none border-muted-foreground data-[state=checked]:border-foreground data-[state=checked]:bg-foreground data-[state=checked]:text-background" />
                    <MakeMark make={m.make} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-foreground">
                        {m.make} {m.model}
                      </span>
                      <span className="block truncate font-mono text-[11px] text-muted-foreground">{describe(m)}</span>
                    </span>
                    <span className="text-right">
                      <span className="block font-mono text-sm tabular-nums text-foreground">{formatUsd(m.avgPrice)}</span>
                      <QuotedDelta value={quotedChange(m, 12)} className="font-mono text-[11px]" />
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted-foreground">Uncheck anything you do not want. Change it any time from the dashboard.</p>
      </section>

      <section aria-labelledby="owned-heading">
        <h2 id="owned-heading" className="section-label mb-3">
          Your garage
        </h2>
        {answers.owned.length === 0 ? (
          <p className="text-sm text-muted-foreground">No cars added. Add the ones you own in the Garage to see what they are worth.</p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {answers.owned.map((o, i) => {
              const m = bySlug.get(o.slug);
              const ref = decodeOwned(`${o.slug}@${o.year ?? ""}`);
              return (
                <li key={`${o.slug}-${i}`} className="flex items-center gap-3 py-3">
                  <MakeMark make={m?.make ?? o.slug.split("/")[0]} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm text-foreground">{m ? `${m.make} ${m.model}` : o.slug}</span>
                  {ref.year && <span className="font-mono text-sm tabular-nums text-muted-foreground">{ref.year}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};

export default ReadyScreen;
