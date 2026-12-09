import SectionLabel from "@/components/shared/SectionLabel";
import { useMarketModels, useMarketSnapshot } from "@/lib/auctionsQueries";
import { formatUsd } from "@/lib/marketMetrics";

/**
 * Fixed market context, above the range selector because none of it moves with
 * the window. Every figure covers the trailing 12 months of auction results.
 *
 * All of it is neutral type: green and red are reserved for price appreciation
 * and depreciation, and none of these is a price change. Sell-through rising is
 * good news, but colouring it green would teach the reader that green means
 * "up and to the right", which makes the rest of the page unreadable.
 */
const MarketSnapshot = () => {
  const { data: snapshot, isError } = useMarketSnapshot();
  const { data: models } = useMarketModels();

  const pending = isError ? "n/a" : "…";
  const count = (n: number | null | undefined) =>
    n == null ? pending : n.toLocaleString("en-US");

  const decided =
    snapshot?.sales12m != null && snapshot?.bidTo12m != null
      ? snapshot.sales12m + snapshot.bidTo12m
      : 0;
  const sellThrough =
    decided > 0 ? `${Math.round((snapshot.sales12m / decided) * 100)}%` : pending;

  const top = snapshot?.topSale;
  const topName = top
    ? top.title ?? [top.year, top.make, top.model].filter(Boolean).join(" ")
    : snapshot
      ? "None yet"
      : pending;

  const stats: { label: string; value: string; note?: string }[] = [
    { label: "Sold (12 mo)", value: count(snapshot?.sales12m) },
    { label: "Sell-through", value: sellThrough, note: "sold vs. reserve not met" },
    { label: "Top sale (12 mo)", value: topName, note: top ? formatUsd(top.soldPrice) : undefined },
    { label: "Models tracked", value: count(models?.length) },
  ];

  return (
    <div className="mb-6">
      <div className="flex items-center gap-6 overflow-x-auto px-1 py-3">
        <SectionLabel className="shrink-0">MARKET SNAPSHOT</SectionLabel>
        <div className="h-4 w-px shrink-0 bg-border" />
        {stats.map((stat, i) => (
          <div key={stat.label} className="flex shrink-0 items-center gap-2">
            <span className="text-xs text-muted-foreground">{stat.label}:</span>
            <span className="max-w-[16rem] truncate text-xs font-medium text-foreground">{stat.value}</span>
            {stat.note && (
              <span className="text-[11px] tabular-nums text-muted-foreground">{stat.note}</span>
            )}
            {i < stats.length - 1 && <div className="ml-4 h-3 w-px bg-border" />}
          </div>
        ))}
      </div>
    </div>
  );
};

export default MarketSnapshot;
