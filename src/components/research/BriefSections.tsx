import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Link2, Printer } from "lucide-react";
import DeltaBadge from "@/components/shared/DeltaBadge";
import SectionLabel from "@/components/shared/SectionLabel";
import PanelMessage from "@/components/shared/PanelMessage";
import { formatUsd, formatUsdCompact, formatCount } from "@/lib/marketMetrics";
import { PRICE_BANDS, type Mover, type TopSale } from "@/lib/researchBrief";
import { after } from "@/lib/timers";
import { cn } from "@/lib/utils";

/**
 * The building blocks of a research brief. Rules and dense rows, not cards
 * (see docs/plans/ui-overhaul.md, Research briefs). Green and red appear only
 * on price changes; counts, shares and bars are neutral.
 */

const shortDate = (iso: string | null) =>
  iso
    ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : "";

/** Copy link and print. Hidden on paper. */
export function ShareActions() {
  const [copied, setCopied] = useState(false);
  const cancelReset = useRef<(() => void) | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      cancelReset.current?.();
      cancelReset.current = after(2000, () => {
        cancelReset.current = null;
        setCopied(false);
      });
    } catch {
      // Clipboard can be refused (permissions, insecure context); the URL bar still has it.
    }
  };
  const btn =
    "flex h-8 items-center gap-1.5 border border-border px-2.5 font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground transition-colors hover:border-border-hover hover:text-foreground";
  return (
    <div className="flex gap-2 print:hidden">
      <button type="button" onClick={copy} className={btn} aria-live="polite">
        {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Link2 className="h-3.5 w-3.5" aria-hidden />}
        {copied ? "Copied" : "Copy link"}
      </button>
      <button type="button" onClick={() => window.print()} className={btn}>
        <Printer className="h-3.5 w-3.5" aria-hidden />
        Print
      </button>
    </div>
  );
}

/** Ten highest sales: rank, car, date, hammer price, linking out to the result. */
export function TopSalesTable({ sales, loading }: { sales: TopSale[] | undefined; loading?: boolean }) {
  return (
    // Ten rows: names wrap to two lines on a phone. Height measured at 375 and 640px.
    <section aria-labelledby="top-sales" className={cn("min-w-0", loading && "min-h-[700px] sm:min-h-[600px]")}>
      <SectionLabel id="top-sales">Top sales</SectionLabel>
      {loading ? (
        <PanelMessage busy className="mt-3">Loading top sales…</PanelMessage>
      ) : !sales || sales.length === 0 ? (
        <PanelMessage className="mt-3">No sales in this period.</PanelMessage>
      ) : (
        <table className="mt-3 w-full border-t border-border text-sm">
          <tbody>
            {sales.map((s) => (
              <tr key={s.id} className="border-b border-border">
                <td className="w-8 py-2 pr-2 font-mono text-xs tabular-nums text-muted-foreground">{s.rank}</td>
                <td className="min-w-0 py-2 pr-3">
                  {s.slug ? (
                    <Link to={`/car/${s.slug}`} className="text-foreground hover:underline">
                      {s.name}
                    </Link>
                  ) : (
                    <span className="text-foreground">{s.name}</span>
                  )}
                  <span className="block font-mono text-[11px] text-muted-foreground">
                    {shortDate(s.soldDate)}
                    {s.url && (
                      <span className="print:hidden">
                        {" · "}
                        <a href={s.url} target="_blank" rel="noreferrer" className="hover:text-foreground">
                          On BaT
                        </a>
                      </span>
                    )}
                  </span>
                </td>
                <td className="py-2 text-right font-mono tabular-nums text-foreground">{formatUsd(s.price)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/**
 * Sold count per fixed price band as horizontal bars. Neutral fill: the bars
 * show where sales sit, not whether anything rose or fell.
 */
export function PriceDistribution({ counts, loading }: { counts: number[] | undefined; loading?: boolean }) {
  const total = counts?.reduce((a, b) => a + b, 0) ?? 0;
  const max = counts ? Math.max(...counts) : 0;
  return (
    // Height of the loaded bands, measured at 375 and 640px.
    <section aria-labelledby="price-distribution" className={cn("min-w-0", loading && "min-h-[240px] sm:min-h-[223px]")}>
      <SectionLabel id="price-distribution">Price distribution</SectionLabel>
      {loading ? (
        <PanelMessage busy className="mt-3">Loading the distribution…</PanelMessage>
      ) : !counts || total === 0 ? (
        <PanelMessage className="mt-3">No sales in this period.</PanelMessage>
      ) : (
        <>
          <ul className="mt-3 space-y-1.5" aria-label="Sales by price band">
            {PRICE_BANDS.map((label, i) => {
              const share = (counts[i] / total) * 100;
              return (
                <li key={label} className="grid grid-cols-[92px_1fr_88px] items-center gap-3 text-xs">
                  <span className="font-mono text-muted-foreground">{label}</span>
                  <span className="h-3 bg-muted" aria-hidden>
                    <span
                      className="block h-full bg-highlight print:bg-foreground"
                      style={{ width: max ? `${(counts[i] / max) * 100}%` : 0 }}
                    />
                  </span>
                  <span className="text-right font-mono tabular-nums text-foreground">
                    {formatCount(counts[i])}
                    <span className="ml-1.5 text-muted-foreground">{share.toFixed(share < 1 && share > 0 ? 1 : 0)}%</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 font-mono text-[11px] text-muted-foreground">
            {formatCount(total)} sold · fixed bands, so briefs compare bar for bar
          </p>
        </>
      )}
    </section>
  );
}

function MoverRows({ movers }: { movers: Mover[] }) {
  return (
    <table className="mt-2 w-full border-t border-border text-sm">
      <tbody>
        {movers.map((m) => (
          <tr key={m.model.id} className="border-b border-border">
            <td className="min-w-0 py-2 pr-3">
              <Link to={`/car/${m.model.id}`} className="text-foreground hover:underline">
                {m.model.make} {m.model.model}
              </Link>
              <span className="block font-mono text-[11px] tabular-nums text-muted-foreground">
                {formatUsdCompact(m.from)} → {formatUsdCompact(m.to)}
              </span>
            </td>
            <td className="py-2 text-right font-mono">
              <DeltaBadge value={m.change} showArrow={false} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Biggest risers and fallers, each its own list so neither crowds out the other. */
export function MoversSection({
  gainers,
  losers,
  windowLabel,
  loading,
  className,
}: {
  gainers: Mover[];
  losers: Mover[];
  windowLabel: string;
  loading?: boolean;
  className?: string;
}) {
  return (
    <section
      aria-labelledby="movers"
      // Five rows a side, stacked below 768px. Heights measured at 375, 640, 768 and 1024px.
      className={cn("min-w-0", loading && "min-h-[731px] sm:min-h-[715px] md:min-h-[380px] lg:min-h-[364px]", className)}
    >
      <SectionLabel id="movers">Biggest moves · {windowLabel}</SectionLabel>
      {loading ? (
        <PanelMessage busy className="mt-3">Loading model prices…</PanelMessage>
      ) : gainers.length === 0 && losers.length === 0 ? (
        <PanelMessage className="mt-3">
          No model had enough sales at both ends of the window to measure a move.
        </PanelMessage>
      ) : (
        <div className="mt-3 grid gap-6 md:grid-cols-2">
          <div>
            <h3 className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">Rising</h3>
            {gainers.length ? <MoverRows movers={gainers} /> : <p className="mt-2 text-xs text-muted-foreground">None rose.</p>}
          </div>
          <div>
            <h3 className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">Falling</h3>
            {losers.length ? <MoverRows movers={losers} /> : <p className="mt-2 text-xs text-muted-foreground">None fell.</p>}
          </div>
        </div>
      )}
      <p className="mt-2 font-mono text-[11px] text-muted-foreground">
        Rolling three-month median at each end, each resting on ten or more sales; collector cars with 24+ sales a year.
      </p>
    </section>
  );
}

/** Definitions at the foot of every brief: what each figure is and is not. */
export function BriefNotes({ notes }: { notes: [string, string][] }) {
  return (
    <section aria-labelledby="brief-notes" className="border-t border-border pt-6">
      <SectionLabel id="brief-notes">About these figures</SectionLabel>
      <dl className="mt-3 grid gap-x-8 gap-y-3 text-xs leading-relaxed md:grid-cols-2">
        {notes.map(([term, body]) => (
          <div key={term}>
            <dt className="font-medium text-foreground">{term}</dt>
            <dd className="mt-0.5 text-muted-foreground">{body}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
