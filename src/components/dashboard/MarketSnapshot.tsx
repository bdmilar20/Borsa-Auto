import { useMarketModels, useMarketSnapshot } from "@/lib/auctionsQueries";
import { Skeleton } from "@/components/ui/skeleton";
import { formatUsd, formatCount } from "@/lib/marketMetrics";
import { saleNote } from "@/lib/saleTitle";

const COLUMNS = { gridTemplateColumns: "repeat(auto-fit, minmax(clamp(calc(25% - 1px), (600px - 100%) * 999, calc(50% - 1px)), 1fr))" };

const MarketSnapshot = () => {
  const { data: snapshot, isLoadingError } = useMarketSnapshot();
  const { data: models, isLoadingError: modelsFailed } = useMarketModels();

  const sold12m = models ? models.reduce((sum, m) => sum + m.auctionVolume, 0) : null;

  const sold = snapshot?.sales12m;
  const bidTo = snapshot?.bidTo12m;
  const decided = sold != null && bidTo != null ? sold + bidTo : 0;
  const sellThrough = sold != null && decided > 0 ? `${Math.round((sold / decided) * 100)}%` : null;

  const top = snapshot?.topSale;
  const topName = top ? saleNote(top.title ?? [top.year, top.make, top.model].filter(Boolean).join(" "), top.soldDate) : undefined;

  const stats: { label: string; value: string | null; note?: string }[] = [
    { label: "Sold · 12 mo", value: modelsFailed ? "n/a" : sold12m == null ? null : formatCount(sold12m) },
    {
      label: "Sell-through",
      value: sellThrough ?? (snapshot || isLoadingError ? "n/a" : null),
      note: "sold vs. reserve not met",
    },
    {
      label: "Top sale · 12 mo",
      value: isLoadingError ? "n/a" : top ? formatUsd(top.soldPrice) : snapshot ? "None yet" : null,
      note: topName,
    },
    { label: "Models tracked", value: modelsFailed ? "n/a" : models ? formatCount(models.length) : null },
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
