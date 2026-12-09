import { describe, expect, it } from "vitest";
import {
  endingWithin,
  formatBid,
  syncedLabel,
  thumbnailAt,
  timeLeft,
  toLiveAuctions,
  type LiveAuctionRow,
} from "@/lib/liveAuctions";

const NOW = Date.parse("2026-12-09T18:00:00Z");

const row = (over: Partial<LiveAuctionRow> = {}): LiveAuctionRow => ({
  bat_listing_id: 1,
  url: "https://bringatrailer.com/listing/x/",
  title: "1975 Pontiac Firebird",
  year: 1975,
  make: "Pontiac",
  current_bid: 30750,
  currency: "USD",
  no_reserve: false,
  ends_at: "2026-12-09T20:00:00Z",
  thumbnail_url: null,
  country_code: "US",
  excerpt: null,
  fetched_at: "2026-12-09T17:07:00Z",
  ...over,
});

describe("toLiveAuctions", () => {
  it("sorts soonest first and reports the latest sync", () => {
    const feed = toLiveAuctions([
      row({ bat_listing_id: 2, ends_at: "2026-12-10T10:00:00Z", fetched_at: "2026-12-09T17:07:00Z" }),
      row({ bat_listing_id: 1, ends_at: "2026-12-09T19:00:00Z", fetched_at: "2026-12-09T17:07:00Z" }),
    ]);
    expect(feed.auctions.map((a) => a.id)).toEqual([1, 2]);
    expect(feed.fetchedAt).toBe(Date.parse("2026-12-09T17:07:00Z"));
  });

  it("reports no sync time for an empty table rather than a bogus one", () => {
    expect(toLiveAuctions([]).fetchedAt).toBeNull();
  });

  it("drops a row whose end date will not parse", () => {
    expect(toLiveAuctions([row({ ends_at: "not a date" })]).auctions).toEqual([]);
  });
});

describe("endingWithin", () => {
  const feed = toLiveAuctions([
    row({ bat_listing_id: 1, ends_at: "2026-12-09T19:00:00Z" }), // in 1h
    row({ bat_listing_id: 2, ends_at: "2026-12-10T06:00:00Z" }), // in 12h
    row({ bat_listing_id: 3, ends_at: "2026-12-09T17:00:00Z" }), // already over
  ]);

  it("takes what closes inside the window", () => {
    expect(endingWithin(feed.auctions, 6, NOW).map((a) => a.id)).toEqual([1]);
    expect(endingWithin(feed.auctions, 24, NOW).map((a) => a.id)).toEqual([1, 2]);
  });

  it("leaves out auctions the next sync has not removed yet", () => {
    expect(endingWithin(feed.auctions, 24, NOW).map((a) => a.id)).not.toContain(3);
  });
});

describe("timeLeft", () => {
  it("shows at most two units and drops a zero second unit", () => {
    expect(timeLeft(NOW + 2 * 86_400_000 + 4 * 3_600_000, NOW)).toBe("2d 4h");
    expect(timeLeft(NOW + 2 * 86_400_000, NOW)).toBe("2d");
    expect(timeLeft(NOW + 4 * 3_600_000 + 12 * 60_000, NOW)).toBe("4h 12m");
    expect(timeLeft(NOW + 3 * 3_600_000, NOW)).toBe("3h");
    expect(timeLeft(NOW + 38 * 60_000, NOW)).toBe("38m");
  });

  it("counts seconds in the last minute, and says so once it is over", () => {
    expect(timeLeft(NOW + 51_000, NOW)).toBe("51s");
    expect(timeLeft(NOW, NOW)).toBe("Ended");
    expect(timeLeft(NOW - 1000, NOW)).toBe("Ended");
  });
});

describe("formatBid", () => {
  it("formats in the lot's own currency", () => {
    expect(formatBid(30750, "USD")).toBe("$30,750");
    expect(formatBid(42000, "EUR")).toBe("€42,000");
  });

  it("says there are no bids rather than showing zero", () => {
    expect(formatBid(null, "USD")).toBe("No bids");
  });
});

describe("syncedLabel", () => {
  it("is null when nothing has synced", () => {
    expect(syncedLabel(null)).toBeNull();
  });

  it("names the time so a stale bid reads as stale", () => {
    expect(syncedLabel(Date.parse("2026-12-09T17:07:00Z"))).toMatch(/^Synced \d{2}:\d{2}/);
  });
});

describe("thumbnailAt", () => {
  it("asks BaT's CDN for the width it is drawn at", () => {
    expect(thumbnailAt("https://bringatrailer.com/x.jpg", 480)).toBe("https://bringatrailer.com/x.jpg?w=480");
  });

  it("is undefined when there is no photo, so no empty src is rendered", () => {
    expect(thumbnailAt(null, 480)).toBeUndefined();
  });
});
