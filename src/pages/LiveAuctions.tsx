import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { AreaChart, Area, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import AppLayout from "@/components/layout/AppLayout";
import SectionLabel from "@/components/shared/SectionLabel";
import LiveBadge from "@/components/shared/LiveBadge";
import { auctions, Auction } from "@/data/mockData";
import { supabase } from "@/integrations/supabase/client";
import { Heart, Car, Clock } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChartTooltipProps } from "@/lib/chartTooltip";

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

const BidTooltip = ({ active, payload, label }: ChartTooltipProps) => {
  if (!active || !payload?.length) return null;
  return (
    // Surface from `--popover` rather than a hardcoded #1A1A1E, which was a
    // blue-tinted grey retired with the old palette.
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg shadow-black/40">
      <p className="tabular-nums text-foreground">${payload[0].value?.toLocaleString()}</p>
      <p className="text-muted-foreground">{label}</p>
    </div>
  );
};

// Parse timeLeft string to hours for progress/urgency calculations
function parseTimeLeftHours(timeLeft: string): number {
  let hours = 0;
  const dMatch = timeLeft.match(/(\d+)d/);
  const hMatch = timeLeft.match(/(\d+)h/);
  const mMatch = timeLeft.match(/(\d+)m/);
  if (dMatch) hours += parseInt(dMatch[1]) * 24;
  if (hMatch) hours += parseInt(hMatch[1]);
  if (mMatch) hours += parseInt(mMatch[1]) / 60;
  return hours;
}

// Estimate total auction duration as 7 days for progress bar
function auctionProgress(timeLeft: string): number {
  const hoursLeft = parseTimeLeftHours(timeLeft);
  const totalHours = 7 * 24; // 7-day auction
  return Math.min(100, Math.max(0, ((totalHours - hoursLeft) / totalHours) * 100));
}

const LiveAuctions = () => {
  const [tab, setTab] = useState<TabFilter>("live");
  const [watched, setWatched] = useState<Set<string>>(new Set());
  const [selectedAuction, setSelectedAuction] = useState<Auction | null>(null);
  const [selectedSold, setSelectedSold] = useState<AuctionResult | null>(null);

  // Results tab filters
  const [resultsMake, setResultsMake] = useState("all");
  const [resultsDateRange, setResultsDateRange] = useState("90");

  const liveAuctions = auctions.filter(a => a.status === "live");
  const endingSoonAuctions = auctions.filter(a => a.status === "ending-soon")
    .sort((a, b) => parseTimeLeftHours(a.timeLeft) - parseTimeLeftHours(b.timeLeft));

  const liveCount = liveAuctions.length;
  const endingTodayCount = auctions.filter(a =>
    (a.status === "live" || a.status === "ending-soon") && parseTimeLeftHours(a.timeLeft) < 24
  ).length;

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

  const toggleWatch = (id: string) => {
    const next = new Set(watched);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setWatched(next);
  };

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
        <div>
          <p className="text-xs text-muted-foreground mb-4 uppercase tracking-[0.06em]">
            Live · {liveCount} active auctions
          </p>
          <div className="grid grid-cols-3 gap-4">
            {liveAuctions.map((a) => {
              const hoursLeft = parseTimeLeftHours(a.timeLeft);
              const progress = auctionProgress(a.timeLeft);
              return (
                <div
                  key={a.id}
                  onClick={() => setSelectedAuction(a)}
                  className="rounded-xl border border-border bg-card overflow-hidden transition-colors hover:border-border-hover cursor-pointer"
                >
                  <div className="relative h-[180px] flex items-center justify-center bg-surface">
                    <Car className="h-12 w-12 text-muted-foreground/20" />
                    <button
                      onClick={(e) => { e.stopPropagation(); toggleWatch(a.id); }}
                      className="absolute top-3 left-3"
                    >
                      <Heart className={`h-5 w-5 ${watched.has(a.id) ? 'fill-highlight text-highlight' : 'text-muted-foreground/50'}`} />
                    </button>
                    <div className="absolute top-3 right-3">
                      <LiveBadge fast={hoursLeft < 12} />
                    </div>
                    {a.noReserve && (
                      <span className="absolute bottom-3 left-3 rounded-full border border-up/30 bg-up/10 px-2 py-0.5 text-[10px] font-medium text-up">No Reserve</span>
                    )}
                    {a.reserveNotMet && (
                      <span className="absolute bottom-3 left-3 rounded-full border border-down/30 bg-down/10 px-2 py-0.5 text-[10px] font-medium text-down">Reserve Not Met</span>
                    )}
                  </div>
                  <div className="p-5">
                    <p className="text-[15px] text-foreground mb-1">{a.year} {a.carName}</p>
                    <p className="text-[22px] font-semibold text-foreground tabular-nums mb-1">
                      ${a.currentBid.toLocaleString()}
                    </p>
                    <p className="text-[13px] text-highlight mb-1">{a.timeLeft}</p>
                    <p className="text-xs text-muted-foreground mb-3">{a.bidCount} bids</p>
                    <Progress value={progress} className="h-1 bg-border" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===== ENDING SOON TAB ===== */}
      {tab === "ending-soon" && (
        <div>
          <p className="text-xs text-muted-foreground mb-4 uppercase tracking-[0.06em]">
            Ending Soon · {endingSoonAuctions.length} auctions closing
          </p>
          <div className="rounded-xl border border-border overflow-hidden">
            {endingSoonAuctions.map((a) => {
              const hoursLeft = parseTimeLeftHours(a.timeLeft);
              const isUrgent = hoursLeft < 6;
              return (
                <div
                  key={a.id}
                  onClick={() => setSelectedAuction(a)}
                  className={`flex items-center justify-between px-5 py-4 border-b border-border hover:bg-surface-hover transition-colors cursor-pointer ${isUrgent ? 'border-l-2 border-l-down' : ''}`}
                >
                  <div className="flex items-center gap-4 flex-1 min-w-0">
                    <div className="h-10 w-10 rounded-lg bg-surface flex items-center justify-center shrink-0">
                      <Car className="h-5 w-5 text-muted-foreground/30" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[15px] text-foreground font-medium truncate">{a.year} {a.carName}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-muted-foreground">{a.bidCount} bids</span>
                        {a.noReserve && (
                          <span className="rounded-full border border-up/30 bg-up/10 px-1.5 py-0.5 text-[10px] font-medium text-up">NR</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-right flex items-center gap-8">
                    <p className="text-[20px] font-semibold text-foreground tabular-nums">
                      ${a.currentBid.toLocaleString()}
                    </p>
                    <p className={`text-[16px] font-semibold tabular-nums min-w-[100px] text-right ${isUrgent ? 'text-down' : 'text-highlight'}`}>
                      {a.timeLeft}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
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

      {/* Auction Detail Modal */}
      <Dialog open={!!selectedAuction} onOpenChange={() => setSelectedAuction(null)}>
        <DialogContent className="bg-card border-border sm:max-w-[560px] sm:rounded-2xl">
          {selectedAuction && (
            <>
              <DialogHeader>
                <DialogTitle className="text-xl font-semibold text-foreground">
                  {selectedAuction.year} {selectedAuction.carName}
                </DialogTitle>
              </DialogHeader>
              <div className="mt-4">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Current Bid</p>
                    <p className="text-3xl font-semibold text-foreground tabular-nums">${selectedAuction.currentBid.toLocaleString()}</p>
                  </div>
                  <div className="text-right">
                    {selectedAuction.status !== "sold" && (
                      <p className="text-highlight text-sm">{selectedAuction.timeLeft} remaining</p>
                    )}
                    <p className="text-xs text-muted-foreground">{selectedAuction.bidCount} bids</p>
                    {selectedAuction.estimate && (
                      <p className="text-xs text-muted-foreground">Est. ${selectedAuction.estimate.toLocaleString()}</p>
                    )}
                  </div>
                </div>
                {selectedAuction.bidHistory && selectedAuction.bidHistory.length > 0 && (
                  <div>
                    <SectionLabel className="mb-2">BID HISTORY</SectionLabel>
                    <div className="h-[200px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={selectedAuction.bidHistory}>
                          <defs>
                            <linearGradient id="bidGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="hsl(var(--up))" stopOpacity={0.12} />
                              <stop offset="100%" stopColor="hsl(var(--up))" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <XAxis dataKey="time" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                          <YAxis hide />
                          <Tooltip content={<BidTooltip />} />
                          <Area
                            type="stepAfter"
                            dataKey="amount"
                            stroke="hsl(var(--up))"
                            strokeWidth={2}
                            fill="url(#bidGrad)"
                            dot={{ r: 3, fill: 'hsl(var(--up))', stroke: 'none' }}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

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
