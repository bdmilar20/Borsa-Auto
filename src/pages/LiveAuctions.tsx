import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import AppLayout from "@/components/layout/AppLayout";
import LiveBadge from "@/components/shared/LiveBadge";
import PanelMessage from "@/components/shared/PanelMessage";
import { supabase } from "@/integrations/supabase/client";
import { useLiveAuctions } from "@/lib/auctionsQueries";
import {
  URGENT_MS,
  endingWithin,
  formatBid,
  hasEnded,
  syncedLabel,
  thumbnailAt,
  timeLeft,
  type LiveAuction,
  type LiveAuctionFeed,
} from "@/lib/liveAuctions";
import { Clock } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type TabFilter = "live" | "ending-soon" | "results";

interface AuctionResult {
  id: number;
  make: string | null;
  model: string | null;
  year: number | null;
  sold_price: number | null;
  sold_date: string | null;
  bid_count: number | null;
  has_reserve: boolean | null;
  photo_url: string | null;
  url: string | null;
  condition_notes: string | null;
}

/**
 * A running auction. The whole card is a link to BaT: the bid, the bidder count
 * and the comments live there and change by the second, and we hold an hourly
 * snapshot — sending the reader to the source beats rendering a stale copy of it.
 */
const LiveCard = ({ auction, now }: { auction: LiveAuction; now: number }) => {
  const left = auction.endsAt - now;
  const urgent = left <= URGENT_MS;
  return (
    <a
      href={auction.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex flex-col border border-border bg-background transition-colors hover:border-border-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-surface">
        {auction.thumbnailUrl && (
          <img
            src={thumbnailAt(auction.thumbnailUrl, 480)}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        )}
        <div className="absolute right-2 top-2">
          <LiveBadge fast={urgent} />
        </div>
        {auction.noReserve && (
          <span className="absolute bottom-2 left-2 border border-border bg-background/90 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-foreground">
            No reserve
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <p className="line-clamp-2 text-[13px] leading-snug text-foreground">{auction.title}</p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <span className="font-mono text-[17px] font-medium tabular-nums text-foreground">
            {formatBid(auction.currentBid, auction.currency)}
          </span>
          <span
            className={cn(
              "font-mono text-[12px] tabular-nums",
              urgent ? "text-highlight" : "text-muted-foreground",
            )}
          >
            {timeLeft(auction.endsAt, now)}
          </span>
        </div>
      </div>
    </a>
  );
};

/** Shared empty and error states, so both tabs say the same thing. */
const FeedState = ({ isLoading, isError }: { isLoading: boolean; isError: boolean }) =>
  isLoading ? (
    <PanelMessage busy>Loading auctions running now…</PanelMessage>
  ) : isError ? (
    <PanelMessage>Live auctions are unavailable right now.</PanelMessage>
  ) : (
    <PanelMessage>No auctions are running. The next sync is within the hour.</PanelMessage>
  );

const LiveGrid = ({
  feed,
  now,
  isLoading,
  isError,
}: {
  feed: LiveAuctionFeed | undefined;
  now: number;
  isLoading: boolean;
  isError: boolean;
}) => {
  const running = (feed?.auctions ?? []).filter((a) => !hasEnded(a, now));
  if (running.length === 0) return <FeedState isLoading={isLoading} isError={isError} />;
  return (
    <div>
      <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
        {running.length.toLocaleString("en-US")} running on Bring a Trailer
        {feed?.fetchedAt != null && ` · ${syncedLabel(feed.fetchedAt)}`}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 min-[2200px]:grid-cols-5">
        {running.slice(0, 120).map((a) => (
          <LiveCard key={a.id} auction={a} now={now} />
        ))}
      </div>
      {running.length > 120 && (
        <p className="mt-4 font-mono text-[11px] text-muted-foreground">
          Showing the 120 closing soonest.{" "}
          <a
            href="https://bringatrailer.com/auctions/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4 hover:text-foreground"
          >
            All {running.length.toLocaleString("en-US")} on BaT
          </a>
        </p>
      )}
    </div>
  );
};

const EndingSoonList = ({
  feed,
  now,
  isLoading,
  isError,
}: {
  feed: LiveAuctionFeed | undefined;
  now: number;
  isLoading: boolean;
  isError: boolean;
}) => {
  const soon = endingWithin(feed?.auctions ?? [], 24, now);
  if (soon.length === 0) return <FeedState isLoading={isLoading} isError={isError} />;
  return (
    <div>
      <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
        {soon.length} closing in the next 24 hours
        {feed?.fetchedAt != null && ` · ${syncedLabel(feed.fetchedAt)}`}
      </p>
      <div className="border border-border">
        {soon.map((a) => {
          const urgent = a.endsAt - now <= URGENT_MS;
          return (
            <a
              key={a.id}
              href={a.url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "flex items-center gap-4 border-b border-border px-4 py-3 transition-colors last:border-b-0 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring",
                urgent && "shadow-[inset_2px_0_0_hsl(var(--highlight))]",
              )}
            >
              <div className="h-12 w-16 shrink-0 overflow-hidden bg-surface">
                {a.thumbnailUrl && (
                  <img
                    src={thumbnailAt(a.thumbnailUrl, 160)}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] text-foreground">{a.title}</p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {a.make ?? "—"}
                  {a.noReserve && " · No reserve"}
                  {a.countryCode && a.countryCode !== "US" && ` · ${a.countryCode}`}
                </p>
              </div>
              <span className="shrink-0 font-mono text-[16px] font-medium tabular-nums text-foreground">
                {formatBid(a.currentBid, a.currency)}
              </span>
              <span
                className={cn(
                  "w-[76px] shrink-0 text-right font-mono text-[13px] tabular-nums",
                  urgent ? "text-highlight" : "text-muted-foreground",
                )}
              >
                {timeLeft(a.endsAt, now)}
              </span>
            </a>
          );
        })}
      </div>
    </div>
  );
};

/**
 * A clock for the countdowns. One interval for the page rather than one per
 * card, and a second is the shortest unit any countdown shows.
 */
function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

const LiveAuctions = () => {
  const [tab, setTab] = useState<TabFilter>("live");
  const [selectedSold, setSelectedSold] = useState<AuctionResult | null>(null);
  const now = useNow();
  const { data: live, isLoading: liveLoading, isError: liveError } = useLiveAuctions();

  // Results tab filters
  const [resultsMake, setResultsMake] = useState("all");
  const [resultsDateRange, setResultsDateRange] = useState("90");

  const liveCount = (live?.auctions ?? []).filter((a) => !hasEnded(a, now)).length;
  const endingTodayCount = endingWithin(live?.auctions ?? [], 24, now).length;

  const { data: auctionResults = [], isLoading: resultsLoading } = useQuery({
    queryKey: ["auction-results", resultsMake, resultsDateRange],
    queryFn: async () => {
      let query = supabase
        .from("auctions")
        .select("id, make, model, year, sold_price, sold_date, bid_count, has_reserve, photo_url, url, condition_notes")
        .neq("source", "bringatrailer-non-vehicle")
        .order("sold_date", { ascending: false })
        .limit(20);

      if (resultsMake !== "all") {
        query = query.ilike("make", `%${resultsMake}%`);
      }

      if (resultsDateRange !== "all") {
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - parseInt(resultsDateRange));
        query = query.gte("sold_date", cutoff.toISOString().split("T")[0]);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as AuctionResult[];
    },
  });

  const filteredResults = auctionResults;

  // Results summary stats
  const resultStats = useMemo(() => {
    const total = auctionResults.length;
    if (total === 0) return { total: 0, avgSale: 0, abovePct: 0 };
    const avgSale = Math.round(
      auctionResults.reduce((s, r) => s + (r.sold_price ?? 0), 0) / total
    );
    return { total, avgSale, abovePct: 0 };
  }, [auctionResults]);

  const tabs: { label: string; value: TabFilter }[] = [
    { label: "LIVE", value: "live" },
    { label: "ENDING SOON", value: "ending-soon" },
    { label: "RESULTS", value: "results" },
  ];

  const uniqueMakes = useMemo(() => {
    const makes = new Set(auctionResults.map(r => r.make).filter(Boolean) as string[]);
    return Array.from(makes).sort();
  }, [auctionResults]);

  return (
    <AppLayout>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-display text-[32px] leading-tight text-foreground">Auctions</h1>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs">
            <span className="h-2 w-2 rounded-full bg-down animate-pulse" />
            <span className="text-foreground font-medium">{liveCount} Live Now</span>
          </span>
          <span className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs">
            <Clock className="h-3 w-3 text-highlight" />
            <span className="text-foreground font-medium">{endingTodayCount} Ending Today</span>
          </span>
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 mb-6">
        {tabs.map(t => (
          <button
            key={t.value}
            onClick={() => setTab(t.value)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium uppercase tracking-[0.06em] transition-colors ${
              tab === t.value
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ===== LIVE TAB ===== */}
      {tab === "live" && (
        <LiveGrid feed={live} now={now} isLoading={liveLoading} isError={liveError} />
      )}

      {/* ===== ENDING SOON TAB ===== */}
      {tab === "ending-soon" && (
        <EndingSoonList feed={live} now={now} isLoading={liveLoading} isError={liveError} />
      )}

      {/* ===== RESULTS TAB ===== */}
      {tab === "results" && (
        <div>
          {/* Summary stats */}
          <div className="flex items-center gap-6 mb-5 px-1">
            <span className="text-xs text-muted-foreground">
              Showing: <span className="text-foreground font-medium">{resultStats.total} sold</span>
            </span>
            {resultStats.avgSale > 0 && (
              <span className="text-xs text-muted-foreground">
                Avg sale: <span className="text-foreground font-medium tabular-nums">${resultStats.avgSale.toLocaleString()}</span>
              </span>
            )}
          </div>

          {/* Filters */}
          <div className="flex items-center gap-3 mb-5">
            <Select value={resultsMake} onValueChange={setResultsMake}>
              <SelectTrigger className="w-[160px] h-9 text-xs bg-surface border-border">
                <SelectValue placeholder="All Makes" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Makes</SelectItem>
                {uniqueMakes.map(m => (
                  <SelectItem key={m} value={m}>{m}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={resultsDateRange} onValueChange={setResultsDateRange}>
              <SelectTrigger className="w-[140px] h-9 text-xs bg-surface border-border">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">Last 7 days</SelectItem>
                <SelectItem value="30">Last 30 days</SelectItem>
                <SelectItem value="90">Last 90 days</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Results table */}
          <div className="rounded-xl border border-border overflow-hidden">
            {resultsLoading ? (
              <div className="flex items-center justify-center py-16 text-muted-foreground text-sm">
                Loading results…
              </div>
            ) : filteredResults.length === 0 ? (
              <div className="flex items-center justify-center py-16 text-muted-foreground text-sm">
                No results found
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Car</th>
                    <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Sale Date</th>
                    <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Hammer Price</th>
                    <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Bids</th>
                    <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Reserve</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredResults.map(rs => {
                    const carName = [rs.year, rs.make, rs.model].filter(Boolean).join(" ") || "Unknown";
                    return (
                      <tr
                        key={rs.id}
                        onClick={() => setSelectedSold(rs)}
                        className="border-b border-border hover:bg-surface-hover transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-3 text-foreground font-medium">{carName}</td>
                        <td className="px-4 py-3 text-muted-foreground text-xs">{rs.sold_date ?? "—"}</td>
                        <td className="px-4 py-3 text-foreground tabular-nums font-medium">
                          {rs.sold_price != null ? `$${rs.sold_price.toLocaleString()}` : "—"}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground tabular-nums text-xs">{rs.bid_count ?? "—"}</td>
                        <td className="px-4 py-3">
                          {rs.has_reserve === false && (
                            <span className="rounded-full border border-up/30 bg-up/10 px-1.5 py-0.5 text-[10px] font-medium text-up">NR</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Sold Result Detail Modal */}
      <Dialog open={!!selectedSold} onOpenChange={() => setSelectedSold(null)}>
        <DialogContent className="bg-card border-border sm:max-w-[560px] sm:rounded-2xl">
          {selectedSold && (
            <>
              <DialogHeader>
                <DialogTitle className="text-xl font-semibold text-foreground">
                  {[selectedSold.year, selectedSold.make, selectedSold.model].filter(Boolean).join(" ") || "Unknown"}
                </DialogTitle>
              </DialogHeader>
              <div className="mt-4">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Hammer Price</p>
                    <p className="text-3xl font-semibold text-foreground tabular-nums">
                      {selectedSold.sold_price != null ? `$${selectedSold.sold_price.toLocaleString()}` : "—"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">
                      {selectedSold.bid_count != null ? `${selectedSold.bid_count} bids` : ""}
                      {selectedSold.condition_notes ? ` · ${selectedSold.condition_notes}` : ""}
                    </p>
                    {selectedSold.sold_date && (
                      <p className="text-xs text-muted-foreground mt-0.5">Sold {selectedSold.sold_date}</p>
                    )}
                    {selectedSold.url && (
                      <a
                        href={selectedSold.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={e => e.stopPropagation()}
                        className="text-xs text-muted-foreground underline mt-1 inline-block hover:text-foreground"
                      >
                        View on BaT ↗
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default LiveAuctions;
