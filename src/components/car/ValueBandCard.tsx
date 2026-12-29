import SectionLabel from "@/components/shared/SectionLabel";
import { formatUsd } from "@/lib/marketMetrics";
import { MIN_BAND_SALES, type ValueBand } from "@/lib/valueBand";

interface ValueBandCardProps {
  band: ValueBand | null;
  median: number;
  peak: number;
  loading: boolean;
  isError: boolean;
}

const ValueBandCard = ({ band, median, peak, loading, isError }: ValueBandCardProps) => {
  const valuePosition = band
    ? Math.min(97, Math.max(3, ((median - band.p25) / (band.p75 - band.p25 || 1)) * 100))
    : 50;
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <SectionLabel className="mb-3">ESTIMATED MARKET VALUE</SectionLabel>

      {band ? (
        <>
          <div className="relative h-1 rounded-full bg-muted" role="presentation">
            <span
              className="absolute top-1/2 h-2.5 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
              style={{ left: `${valuePosition}%` }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-muted-foreground">
            <span>{formatUsd(band.p25)}</span>
            <span>{formatUsd(band.p75)}</span>
          </div>

          <p className="mt-3 text-xs text-muted-foreground">
            Middle half of {band.count} sales in the last two years. The current median is{" "}
            <span className="tabular-nums text-foreground">{formatUsd(median)}</span>, or{" "}
            {Math.round((median / peak) * 100)}% of its five-year high.
          </p>

          <dl className="mt-4 space-y-2 border-t border-border pt-3 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">Deal below</dt>
              <dd className="tabular-nums text-foreground">{formatUsd(band.p10)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">Premium above</dt>
              <dd className="tabular-nums text-foreground">{formatUsd(band.p90)}</dd>
            </div>
          </dl>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          {loading
            ? "Loading recent sales…"
            : isError
              ? "Recent sales are unavailable right now."
              : `Fewer than ${MIN_BAND_SALES} sales in the last two years — not enough for a value range.`}
        </p>
      )}
    </div>
  );
};

export default ValueBandCard;
