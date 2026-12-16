
export interface LiveAuctionRow {
  bat_listing_id: number;
  url: string;
  title: string;
  year: number | null;
  make: string | null;
  current_bid: number | null;
  currency: string;
  no_reserve: boolean;
  ends_at: string;
  country_code: string | null;
  excerpt: string | null;
  fetched_at: string;
}

export interface LiveAuction {
  id: number;
  url: string;
  title: string;
  year: number | null;
  make: string | null;
  currentBid: number | null;
  currency: string;
  noReserve: boolean;
  endsAt: number;
  countryCode: string | null;
  excerpt: string | null;
  fetchedAt: number;
}

export interface LiveAuctionFeed {
  auctions: LiveAuction[];
  fetchedAt: number | null;
}

export function toLiveAuctions(rows: LiveAuctionRow[]): LiveAuctionFeed {
  const auctions = rows
    .map((r) => ({
      id: r.bat_listing_id,
      url: r.url,
      title: r.title,
      year: r.year,
      make: r.make,
      currentBid: r.current_bid,
      currency: r.currency,
      noReserve: r.no_reserve,
      endsAt: new Date(r.ends_at).getTime(),
      countryCode: r.country_code,
      excerpt: r.excerpt,
      fetchedAt: new Date(r.fetched_at).getTime(),
    }))
    .filter((a) => Number.isFinite(a.endsAt))
    .sort((a, b) => a.endsAt - b.endsAt);
  return {
    auctions,
    fetchedAt: auctions.length > 0 ? Math.max(...auctions.map((a) => a.fetchedAt)) : null,
  };
}

export const hasEnded = (a: LiveAuction, now: number) => a.endsAt <= now;

export const endingWithin = (auctions: LiveAuction[], hours: number, now: number): LiveAuction[] =>
  auctions.filter((a) => !hasEnded(a, now) && a.endsAt - now <= hours * 3_600_000);

export function timeLeft(endsAt: number, now: number): string {
  const ms = endsAt - now;
  if (ms <= 0) return "Ended";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

export const URGENT_MS = 6 * 3_600_000;

export function formatBid(amount: number | null, currency: string): string {
  if (amount == null) return "No bids";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency || "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function syncedLabel(fetchedAt: number | null): string | null {
  if (fetchedAt == null) return null;
  return `Synced ${new Date(fetchedAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`;
}
