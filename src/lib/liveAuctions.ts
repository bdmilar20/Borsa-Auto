/**
 * Auctions running right now, from the `live_auctions` table
 * (supabase/migrations/20261209160000_live_auctions.sql).
 *
 * The table is a snapshot synced hourly by `scripts/ingest/live.ts`, not a
 * stream: `currentBid` is the high bid as of `fetchedAt`. Everything here keeps
 * that distinction visible, because a bid on a running auction is not a price
 * and must never be read as one. Settled results live in `auctions` and are the
 * only input to prices and indexes.
 */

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
  thumbnail_url: string | null;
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
  /** Epoch ms. */
  endsAt: number;
  thumbnailUrl: string | null;
  countryCode: string | null;
  excerpt: string | null;
  /** Epoch ms the row was last written: how stale `currentBid` may be. */
  fetchedAt: number;
}

export interface LiveAuctionFeed {
  auctions: LiveAuction[];
  /** The most recent sync, or null when the table is empty. */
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
      thumbnailUrl: r.thumbnail_url,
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

/** Auctions whose scheduled end has passed but that the next sync has not removed. */
export const hasEnded = (a: LiveAuction, now: number) => a.endsAt <= now;

/** Everything closing within `hours`, soonest first, excluding ones already past. */
export const endingWithin = (auctions: LiveAuction[], hours: number, now: number): LiveAuction[] =>
  auctions.filter((a) => !hasEnded(a, now) && a.endsAt - now <= hours * 3_600_000);

/**
 * "2d 4h", "4h 12m", "38m", "51s".
 *
 * Two units at most, and the second is dropped once it is zero, so the string
 * never reads "2d 0h". Under a minute it counts seconds, because at that point
 * the number changing is the point.
 */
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

/** Under this many ms left, a listing is worth drawing attention to. */
export const URGENT_MS = 6 * 3_600_000;

/** A bid in its own currency. BaT sells a handful of lots in EUR and GBP. */
export function formatBid(amount: number | null, currency: string): string {
  if (amount == null) return "No bids";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency || "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * A thumbnail at the width it is drawn at.
 *
 * BaT's CDN resizes on a `w` query parameter. The ingest stores the bare URL so
 * one photo is one row value, and each surface asks for the size it needs:
 * the originals are 2,000px JPEGs around 250 KB, and a grid of 120 of them is
 * 30 MB of pictures drawn at 300px.
 */
export const thumbnailAt = (url: string | null, width: number): string | undefined =>
  url ? `${url}?w=${width}` : undefined;

/** "synced 14:05" — so an hour-old bid is read as an hour old. */
export function syncedLabel(fetchedAt: number | null): string | null {
  if (fetchedAt == null) return null;
  return `Synced ${new Date(fetchedAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`;
}
