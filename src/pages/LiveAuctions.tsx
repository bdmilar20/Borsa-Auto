import { useState } from "react";
import { AreaChart, Area, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import AppLayout from "@/components/layout/AppLayout";
import SectionLabel from "@/components/shared/SectionLabel";
import LiveBadge from "@/components/shared/LiveBadge";
import { auctions, recentlySold, Auction } from "@/data/mockData";
import { Heart, Car, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type StatusFilter = "all" | "live" | "ending-soon" | "sold";

const BidTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg px-3 py-2 text-xs" style={{ backgroundColor: '#1A1A1E' }}>
      <p className="text-foreground tabular-nums">${payload[0].value?.toLocaleString()}</p>
      <p className="text-muted-foreground">{label}</p>
    </div>
  );
};

const LiveAuctions = () => {
  const [status, setStatus] = useState<StatusFilter>("all");
  const [watched, setWatched] = useState<Set<string>>(new Set());
  const [selectedAuction, setSelectedAuction] = useState<Auction | null>(null);

  const filtered = status === "all" ? auctions : auctions.filter(a => a.status === status);

  const toggleWatch = (id: string) => {
    const next = new Set(watched);
    next.has(id) ? next.delete(id) : next.add(id);
    setWatched(next);
  };

  const statusButtons: { label: string; value: StatusFilter }[] = [
    { label: "ALL", value: "all" },
    { label: "LIVE", value: "live" },
    { label: "ENDING SOON", value: "ending-soon" },
    { label: "SOLD", value: "sold" },
  ];

  return (
    <AppLayout>
      <h1 className="text-[28px] font-semibold text-foreground mb-6">Live Auctions</h1>

      {/* Filter bar */}
      <div className="flex items-center gap-3 mb-6">
        <div className="flex gap-1">
          {statusButtons.map(b => (
            <button
              key={b.value}
              onClick={() => setStatus(b.value)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium uppercase tracking-[0.06em] transition-colors ${
                status === b.value
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {/* Auction grid */}
      <div className="grid grid-cols-3 gap-4">
        {filtered.map((a) => (
          <div
            key={a.id}
            onClick={() => setSelectedAuction(a)}
            className="rounded-xl border border-border bg-card overflow-hidden transition-colors hover:border-border-hover cursor-pointer"
          >
            <div className="relative h-[180px] flex items-center justify-center" style={{ backgroundColor: '#1A1A1E' }}>
              <Car className="h-12 w-12 text-muted-foreground/20" />
              <button
                onClick={(e) => { e.stopPropagation(); toggleWatch(a.id); }}
                className="absolute top-3 left-3"
              >
                <Heart className={`h-5 w-5 ${watched.has(a.id) ? 'fill-amber text-amber' : 'text-muted-foreground/50'}`} />
              </button>
              <div className="absolute top-3 right-3">
                {a.status === "sold" ? (
                  <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">SOLD</span>
                ) : (
                  <LiveBadge />
                )}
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
              {a.status !== "sold" && (
                <p className="text-[13px] text-amber mb-1">{a.timeLeft}</p>
              )}
              <p className="text-xs text-muted-foreground">{a.bidCount} bids</p>
            </div>
          </div>
        ))}
      </div>

      {/* Recently Sold */}
      <div className="mt-10">
        <SectionLabel className="mb-3">RECENTLY SOLD</SectionLabel>
        <div className="rounded-xl border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Car</th>
                <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Hammer Price</th>
                <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Estimate</th>
                <th className="h-10 px-4 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">vs Estimate</th>
              </tr>
            </thead>
            <tbody>
              {recentlySold.map(rs => (
                <tr key={rs.id} className="border-b border-border hover:bg-surface-hover transition-colors">
                  <td className="px-4 py-3 text-foreground font-medium">{rs.carName}</td>
                  <td className="px-4 py-3 text-foreground tabular-nums">${rs.hammerPrice.toLocaleString()}</td>
                  <td className="px-4 py-3 text-muted-foreground tabular-nums">${rs.estimate.toLocaleString()}</td>
                  <td className="px-4 py-3">
                    {rs.result === "above" && (
                      <span className="text-up text-xs font-medium">↑ Above</span>
                    )}
                    {rs.result === "below" && (
                      <span className="text-down text-xs font-medium">↓ Below</span>
                    )}
                    {rs.result === "at" && (
                      <span className="text-muted-foreground text-xs font-medium">→ At estimate</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Auction Detail Modal with Bid History */}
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
                      <p className="text-amber text-sm">{selectedAuction.timeLeft} remaining</p>
                    )}
                    <p className="text-xs text-muted-foreground">{selectedAuction.bidCount} bids</p>
                    {selectedAuction.estimate && (
                      <p className="text-xs text-muted-foreground">Est. ${selectedAuction.estimate.toLocaleString()}</p>
                    )}
                  </div>
                </div>

                {/* Bid History Step Chart */}
                {selectedAuction.bidHistory && selectedAuction.bidHistory.length > 0 && (
                  <div>
                    <SectionLabel className="mb-2">BID HISTORY</SectionLabel>
                    <div className="h-[200px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={selectedAuction.bidHistory}>
                          <defs>
                            <linearGradient id="bidGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="hsl(142, 71%, 45%)" stopOpacity={0.12} />
                              <stop offset="100%" stopColor="hsl(142, 71%, 45%)" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <XAxis dataKey="time" tick={{ fontSize: 10, fill: 'hsl(240, 5%, 46%)' }} axisLine={false} tickLine={false} />
                          <YAxis hide />
                          <Tooltip content={<BidTooltip />} />
                          <Area
                            type="stepAfter"
                            dataKey="amount"
                            stroke="hsl(142, 71%, 45%)"
                            strokeWidth={2}
                            fill="url(#bidGrad)"
                            dot={{ r: 3, fill: 'hsl(142, 71%, 45%)', stroke: 'none' }}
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
    </AppLayout>
  );
};

export default LiveAuctions;
