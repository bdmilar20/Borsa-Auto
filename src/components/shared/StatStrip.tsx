import { cn } from "@/lib/utils";

export interface StatTile {
  label: string;
  value: string;
  /** A second, quieter line: a date, a unit, the model behind the figure. */
  note?: string;
  /** Show a placeholder bar in place of the value: the figure is on its way. */
  loading?: boolean;
}

/**
 * A row of headline figures separated by 1px rules, not cards (Classic.com's
 * market summary, Bloomberg's quote line). Tiles wrap on narrow screens and the
 * rules follow. Numbers are mono and tabular so they line up between pages.
 */
const StatStrip = ({
  tiles,
  busy,
  className,
}: {
  tiles: StatTile[];
  busy?: boolean;
  className?: string;
}) => (
  <div
    className={cn("overflow-hidden border-b border-border", className)}
    aria-busy={busy}
  >
    <dl className="-ml-px flex flex-wrap">
      {tiles.map((t) => (
        <div
          key={t.label}
          className="min-w-[140px] flex-1 basis-[140px] border-l border-t border-border px-4 py-3 first:pl-4"
        >
          <dt className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
            {t.label}
          </dt>
          <dd className="mt-1 font-mono text-lg font-medium tabular-nums text-foreground">
            {t.loading ? (
              <>
                <span className="sr-only">Loading</span>
                <span
                  aria-hidden
                  className="inline-block h-4 w-20 animate-pulse rounded-sm bg-muted align-middle motion-reduce:animate-none"
                />
              </>
            ) : (
              t.value
            )}
          </dd>
          {t.loading ? (
            <dd className="mt-0.5 h-[16.5px]" aria-hidden>
              <span className="block h-2.5 w-14 animate-pulse rounded-sm bg-muted/60 motion-reduce:animate-none" />
            </dd>
          ) : (
            t.note && (
              <dd className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-muted-foreground">
                {t.note}
              </dd>
            )
          )}
        </div>
      ))}
    </dl>
  </div>
);

export default StatStrip;
