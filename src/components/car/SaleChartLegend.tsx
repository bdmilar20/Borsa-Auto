/** Key for the car chart's sale dots, bid diamonds and volume bars, shown only for what is drawn. */
const SaleChartLegend = ({ hasMarkers, hasBids, hasVolume }: { hasMarkers: boolean; hasBids: boolean; hasVolume: boolean }) =>
  hasMarkers || hasVolume ? (
    <p className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[11px] text-muted-foreground">
      {hasMarkers && (
        <span className="inline-flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden><circle cx="5" cy="5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.25" /></svg>
          Individual sale
        </span>
      )}
      {hasMarkers && hasBids && (
        <span className="inline-flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden><path d="M5 1L9 5L5 9L1 5Z" fill="none" stroke="currentColor" strokeWidth="1.25" opacity="0.7" /></svg>
          Bid to, reserve not met
        </span>
      )}
      {hasVolume && (
        <span className="inline-flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden><rect x="2" y="3" width="6" height="7" fill="currentColor" opacity="0.4" /></svg>
          Sales per month
        </span>
      )}
    </p>
  ) : null;

export default SaleChartLegend;
