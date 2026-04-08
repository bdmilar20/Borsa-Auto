import { useState } from "react";
import AppLayout from "@/components/layout/AppLayout";
import SectionLabel from "@/components/shared/SectionLabel";
import LiveBadge from "@/components/shared/LiveBadge";
import { auctions, Auction } from "@/data/mockData";
import { Heart, Car } from "lucide-react";

type StatusFilter = "all" | "live" | "ending-soon" | "sold";

const LiveAuctions = () => {
  const [status, setStatus] = useState<StatusFilter>("all");
  const [watched, setWatched] = useState<Set<string>>(new Set());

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
          <div key={a.id} className="rounded-xl border border-border bg-card overflow-hidden transition-colors hover:border-border-hover">
            <div className="relative h-[180px] flex items-center justify-center" style={{ backgroundColor: '#1A1A1E' }}>
              <Car className="h-12 w-12 text-muted-foreground/20" />
              {/* Watch toggle */}
              <button
                onClick={(e) => { e.stopPropagation(); toggleWatch(a.id); }}
                className="absolute top-3 left-3"
              >
                <Heart className={`h-5 w-5 ${watched.has(a.id) ? 'fill-amber text-amber' : 'text-muted-foreground/50'}`} />
              </button>
              {/* Status badge */}
              <div className="absolute top-3 right-3">
                {a.status === "sold" ? (
                  <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">SOLD</span>
                ) : (
                  <LiveBadge />
                )}
              </div>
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
    </AppLayout>
  );
};

export default LiveAuctions;
