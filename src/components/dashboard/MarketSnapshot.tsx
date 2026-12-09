import { useMarketModels, useMarketSnapshot } from "@/lib/auctionsQueries";
import { Skeleton } from "@/components/ui/skeleton";
import { formatUsd } from "@/lib/marketMetrics";

/**
 * The stat strip under the index chart: fixed market context, none of it moves
 * with the window. Every figure covers the trailing 12 months of auction results.
 *
 * All neutral type: green and red are reserved for price appreciation and
 * depreciation, and none of these is a price change. Sell-through rising is good
 * news, but colouring it green would teach the reader that green means "up and
 * to the right", which makes the rest of the page unreadable.
 *
 * Cells sit on a 1px rule (grid gap over a border-coloured backdrop), so the
 * strip stays tidy however many columns it wraps to.
 */
const MarketSnapshot = () => {
  const { data: snapshot, isError } = useMarketSnapshot();
  const { data: models } = useMarketModels();

  // Sold count comes from the already-loaded model stats, so it is there as soon
  // as the rest of the dashboard is. The auctions-table figures arrive later (and
  // retry on a cold database), so they show a skeleton, not a dash, until then.
  const sold12m = models ? models.reduce((sum, m) => sum + m.auctionVolume, 0) : null;

  const decided =
    snapshot?.sales12m != null && snapshot?.bidTo12m != null ? snapshot.sales12m + snapshot.bidTo12m : 0;
  const sellThrough = decided > 0 ? `${Math.round((snapshot.sales12m / decided) * 100)}%` : null;

  const top = snapshot?.topSale;
  const topName = top ? (top.title ?? [top.year, top.make, top.model].filter(Boolean).join(" ")) : undefined;

  // `null` renders a skeleton; a string renders as-is.
  const stats: { label: string; value: string | null; note?: string }[] = [
    { label: "Sold · 12 mo", value: sold12m == null ? null : sold12m.toLocaleString("en-US") },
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
    { label: "Models tracked", value: models ? models.length.toLocaleString("en-US") : null },
  ];

  return (
    <dl
      aria-label="Market snapshot"
      className="grid grid-cols-2 gap-px border-t border-border bg-border sm:grid-cols-4"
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
