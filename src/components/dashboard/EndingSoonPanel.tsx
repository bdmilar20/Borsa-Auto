import { auctions } from "@/data/mockData";
import LiveBadge from "@/components/shared/LiveBadge";
import SectionLabel from "@/components/shared/SectionLabel";
import { ChevronRight } from "lucide-react";
import { Separator } from "@/components/ui/separator";

const endingSoon = auctions.filter(a => a.status === "ending-soon" || a.status === "live").slice(0, 3);

/* Placeholder market notes. These were previously invented headlines bylined to
   real publications (Hagerty, Road & Track, Autoblog, Bring a Trailer) — made-up
   copy attributed to outlets that never wrote it. Everything here is now
   Borsa Auto's own commentary. Do not attribute placeholder text to a real
   publication. */
const newsItems = [
  { headline: "Porsche 911 SC values hold steady despite broader market softening", source: "Borsa Auto", time: "2h ago" },
  { headline: "Why the Toyota Land Cruiser 80 is still the most-watched SUV on our screener", source: "Borsa Auto", time: "5h ago" },
  { headline: "Winter auction season closes with volume up on last year", source: "Borsa Auto", time: "1d ago" },
  { headline: "The E30 M3: has the market finally peaked, or is there more runway?", source: "Borsa Auto", time: "1d ago" },
  { headline: "Broad market rating hits a 15-year low — what it means for buyers", source: "Borsa Auto", time: "2d ago" },
];

/* Dates are placeholders and need real values before launch. The auction houses
   are real and deliberately named — an events calendar that lists them is
   reporting, not an implied endorsement. */
const upcomingAuctions = [
  { house: "Bonhams", event: "Greenwich Concours", date: "Jun 1, 2026", location: "Greenwich, CT" },
  { house: "Mecum", event: "Chicago", date: "Jun 5, 2026", location: "Chicago, IL" },
  { house: "RM Sotheby's", event: "Villa Erba", date: "Jun 21, 2026", location: "Lake Como, Italy" },
  { house: "Gooding & Company", event: "Pebble Beach Auctions", date: "Aug 15, 2026", location: "Pebble Beach, CA" },
  { house: "RM Sotheby's", event: "New York", date: "Dec 5, 2026", location: "New York, NY" },
];

const EndingSoonPanel = () => (
  <div className="space-y-6">
    {/* Ending Soon */}
    <div>
      <SectionLabel className="mb-3">ENDING SOON</SectionLabel>
      <div className="space-y-2">
        {endingSoon.map((a) => (
          <div key={a.id} className="rounded-xl border border-border bg-card px-3 py-2.5 transition-colors hover:border-border-hover">
            <div className="flex items-start justify-between mb-1">
              <p className="text-[13px] text-foreground leading-tight">{a.year} {a.carName}</p>
              <LiveBadge />
            </div>
            <p className="text-lg font-semibold text-foreground tabular-nums leading-tight">
              ${a.currentBid.toLocaleString()}
            </p>
            <div className="flex items-center justify-between mt-1">
              <p className="text-[12px] text-highlight">{a.timeLeft}</p>
              <p className="text-[11px] text-muted-foreground">{a.bidCount} bids</p>
            </div>
          </div>
        ))}
      </div>
    </div>

    {/* Market News */}
    <div>
      <div className="flex items-center justify-between mb-3">
        <SectionLabel>MARKET NEWS</SectionLabel>
        <a href="#" className="text-[11px] text-highlight hover:underline">View all →</a>
      </div>
      <div>
        {newsItems.map((item, i) => (
          <div key={i}>
            {i > 0 && <Separator className="my-2" />}
            <a href="#" target="_blank" rel="noopener noreferrer" className="group flex items-start gap-2">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] text-foreground leading-snug line-clamp-2 group-hover:text-highlight transition-colors">
                  {item.headline}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">{item.source} · {item.time}</p>
              </div>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0 group-hover:text-highlight transition-colors" />
            </a>
          </div>
        ))}
      </div>
    </div>

    {/* Upcoming Auctions */}
    <div>
      <SectionLabel className="mb-3">UPCOMING AUCTIONS</SectionLabel>
      <div className="space-y-2.5">
        {upcomingAuctions.map((a, i) => (
          <div key={i} className="flex items-start gap-2.5">
            {/* These dots used to be green and amber, which made "an auction is
                scheduled" look like "this went up". Green and red carry one
                meaning in this app; proximity is encoded as brightness instead,
                so the next event on the calendar is the brightest. */}
            <span
              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                i === 0 ? "bg-foreground" : "bg-muted-foreground/40"
              }`}
            />
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-medium text-foreground leading-tight">{a.house}</p>
              <p className="text-[12px] text-muted-foreground">{a.event}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[12px] text-muted-foreground">{a.date}</p>
              <p className="text-[11px] text-muted-foreground/70">{a.location}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground/60 mt-3">Major live auction events · dates subject to change</p>
    </div>
  </div>
);

export default EndingSoonPanel;
