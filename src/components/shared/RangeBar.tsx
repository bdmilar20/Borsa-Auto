const MONTHS_IN_RANGE = 12;

interface RangeBarProps {
  /** Full monthly price history, oldest first. Only the last 12 are used. */
  history: number[];
  /** The figure shown as the headline price — the marker position. */
  current: number;
  className?: string;
}

const compact = (value: number) =>
  value >= 1000 ? `$${Math.round(value / 1000)}k` : `$${Math.round(value)}`;

/**
 * Where the current price sits inside its 52-week low/high.
 *
 * This replaced a 48x28px sparkline on the price cards. At that size a
 * sparkline could not say anything the ±% badge beside it did not already say;
 * the low/high band is a different fact, and it needs no data we don't have —
 * the bounds are derived from `history` at render time.
 */
const RangeBar = ({ history, current, className = "" }: RangeBarProps) => {
  const window = history.slice(-MONTHS_IN_RANGE);
  // Include `current` in the bounds so the marker can never fall outside the
  // track, even if the headline figure disagrees with the history tail.
  const values = window.length > 0 ? [...window, current] : [current];
  const low = Math.min(...values);
  const high = Math.max(...values);

  const span = high - low;
  const raw = span > 0 ? ((current - low) / span) * 100 : 50;
  // Keep the marker inside the track: it is centred on `position`, so an
  // untouched 0 or 100 leaves half of it hanging past the rounded end.
  const position = Math.min(97, Math.max(3, raw));

  // Sitting on the edge of the range is a real signal, not a glitch — say so,
  // otherwise a pinned marker just looks like a broken bar.
  const atExtreme = raw >= 99 ? "At high" : raw <= 1 ? "At low" : null;

  return (
    <div className={className}>
      <div className="mb-2 flex items-baseline justify-between">
        <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
          52-week range
        </p>
        {atExtreme && (
          <p className="text-[10px] uppercase tracking-[0.08em] text-foreground/70">{atExtreme}</p>
        )}
      </div>

      <div className="relative h-1 rounded-full bg-muted" role="presentation">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-foreground/20"
          style={{ width: `${position}%` }}
        />
        <span
          className="absolute top-1/2 h-2.5 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
          style={{ left: `${position}%` }}
        />
      </div>

      <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-muted-foreground">
        <span>{compact(low)}</span>
        <span>{compact(high)}</span>
      </div>
    </div>
  );
};

export default RangeBar;
