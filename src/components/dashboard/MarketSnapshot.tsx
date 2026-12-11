import { useMarketModels, useMarketSnapshot } from "@/lib/auctionsQueries";
import { Skeleton } from "@/components/ui/skeleton";
import { formatUsd, formatCount } from "@/lib/marketMetrics";
import { saleNote } from "@/lib/saleTitle";

/** Four columns when the strip is 600px or wider, otherwise two (see below). */
const COLUMNS = { gridTemplateColumns: "repeat(auto-fit, minmax(clamp(calc(25% - 1px), (600px - 100%) * 999, calc(50% - 1px)), 1fr))" };

/**
 * The stat strip under the index chart: fixed market context, none of it moves
 * with the window. Every figure covers the trailing 12 months of auction results.
 *
 * All neutral type: green and red are reserved for price appreciation and
 * depreciation, and none of these is a price change. Sell-through rising is good
 * news, but colouring it green would teach the reader that green means "up and
 * to the right", which makes the rest of the page unreadable.
 *
 * Cells sit on a 1px rule (grid gap over a border-coloured backdrop). Columns
 * follow the strip's own width, not the viewport's, since the panel can be
 * resized: four across from 600px, two across below, never an odd three that
 * would leave a hole showing the backdrop.
 */
const MarketSnapshot = () => {
  const { data: snapshot, isError } = useMarketSnapshot();
  const { data: models } = useMarketModels();

  // Sold count comes from the already-loaded model stats, so it is there as soon
  // as the rest of the dashboard is. The auctions-table figures arrive later (and
  // retry on a cold database), so they show a skeleton, not a dash, until then.
  const sold12m = models ? models.reduce((sum, m) => sum + m.auctionVolume, 0) : null;

  const sold = snapshot?.sales12m;
  const bidTo = snapshot?.bidTo12m;
  const decided = sold != null && bidTo != null ? sold + bidTo : 0;
  const sellThrough = sold != null && decided > 0 ? `${Math.round((sold / decided) * 100)}%` : null;

  const top = snapshot?.topSale;
  // The car first, then the sale date: a milestone title starts "Lot #250,000", which reads as a price when cut short.
  const topName = top ? saleNote(top.title ?? [top.year, top.make, top.model].filter(Boolean).join(" "), top.soldDate) : undefined;

  // `null` renders a skeleton; a string renders as-is.
  const stats: { label: string; value: string | null; note?: string }[] = [
    { label: "Sold · 12 mo", value: sold12m == null ? null : formatCount(sold12m) },
    {
      label: "Sell-through",
      value: isError ? "n/a" : sellThrough,
      note: "sold vs. reserve not met",
    },
    {
      label: "Top sale · 12 mo",
      value: isError ? "n/a" : top ? formatUsd(top.soldPrice) : snapshot ? "None yet" : null,
      note: topName,
    },
    { label: "Models tracked", value: models ? formatCount(models.length) : null },
  ];

  return (
    <dl
      aria-label="Market snapshot"
      className="grid gap-px border-t border-border bg-border"
      style={COLUMNS}
    >
      {stats.map((stat) => (
        <div key={stat.label} className="min-w-0 bg-background px-[var(--dash-pad)] py-[calc(var(--dash-pad)*0.75)]">
          <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{stat.label}</dt>
          <dd className="mt-1 font-mono text-[17px] font-medium leading-none tracking-tight tabular-nums text-foreground">
            {stat.value ?? <Skeleton className="h-[17px] w-16 rounded-none" aria-label="Loading" />}
          </dd>
          <p className="mt-1 h-3.5 truncate text-[11px] text-muted-foreground" title={stat.note}>
            {stat.note ?? " "}
          </p>
        </div>
      ))}
    </dl>
  );
};

export default MarketSnapshot;
