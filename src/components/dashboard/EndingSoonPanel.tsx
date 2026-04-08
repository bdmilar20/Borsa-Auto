import { auctions } from "@/data/mockData";
import LiveBadge from "@/components/shared/LiveBadge";
import SectionLabel from "@/components/shared/SectionLabel";

const endingSoon = auctions.filter(a => a.status === "ending-soon" || a.status === "live").slice(0, 3);

const trendingTags = ["Air-cooled 911", "E30 M3", "FJ40", "Miura", "Countach", "Early Bronco"];

const EndingSoonPanel = () => (
  <div className="space-y-6">
    <div>
      <SectionLabel className="mb-3">ENDING SOON</SectionLabel>
      <div className="space-y-3">
        {endingSoon.map((a) => (
          <div key={a.id} className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-border-hover">
            <div className="flex items-start justify-between mb-2">
              <p className="text-[15px] text-foreground">{a.year} {a.carName}</p>
              <LiveBadge />
            </div>
            <p className="text-xl font-semibold text-foreground tabular-nums mb-1">
              ${a.currentBid.toLocaleString()}
            </p>
            <p className="text-[13px] text-amber mb-1">{a.timeLeft}</p>
            <p className="text-xs text-muted-foreground">{a.bidCount} bids</p>
          </div>
        ))}
      </div>
    </div>

    <div>
      <SectionLabel className="mb-3">TRENDING</SectionLabel>
      <div className="flex flex-wrap gap-2">
        {trendingTags.map((tag) => (
          <button
            key={tag}
            className="rounded-full border border-border bg-muted px-3 py-1.5 text-xs text-foreground transition-colors hover:border-amber"
          >
            {tag}
          </button>
        ))}
      </div>
    </div>
  </div>
);

export default EndingSoonPanel;
