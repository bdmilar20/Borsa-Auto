import { describe, expect, it } from "vitest";
import { toLiveAuctions, endingWithin, formatBid, syncedLabel, timeLeft } from "@/lib/liveAuctions";
import { splitLotTitle, saleNote, formatSaleDate } from "@/lib/saleTitle";
import { eraOf, decadesSpanned, segmentOf, isCollectorCar, countryOf, describe as describeContext } from "@/lib/carContext";
import type { LiveAuctionRow } from "@/lib/liveAuctions";

const now = Date.parse("2026-12-15T12:00:00Z");
const live = (id: number, endsAt: string, bid: number | null, make = "Porsche"): LiveAuctionRow => ({ bat_listing_id: id, url: `https://example.test/${id}`, title: `${1990 + id} ${make} special`, year: 1990 + id, make, current_bid: bid, currency: id === 2 ? "GBP" : "USD", no_reserve: id === 3, ends_at: endsAt, thumbnail_url: null, country_code: "US", excerpt: null, fetched_at: "2026-12-15T11:00:00.000Z" });

describe("auction-facing money paths", () => {
  it("freezes live auction mapping, ordering, countdowns, bids, and sync labels", () => {
    const feed = toLiveAuctions([live(1, "2026-12-15T13:00:00Z", 12_500), live(2, "2026-12-16T12:00:00Z", null), live(3, "2026-12-14T12:00:00Z", 1_000)]);
    expect({ feed, ending: endingWithin(feed.auctions, 2, now), ended: feed.auctions.map((a) => [a.id, a.endsAt <= now]), times: [timeLeft(now + 90_000, now), timeLeft(now + 3_700_000, now), timeLeft(now - 1, now)], bids: [formatBid(12_500, "USD"), formatBid(null, "USD"), formatBid(12_500, "GBP")], sync: [syncedLabel(now - 60_000), syncedLabel(null)] }).toMatchSnapshot();
  });

  it("freezes title/date notes and car-context classification", () => {
    const cars = [{ yearStart: 1963, yearEnd: 1967, make: "Porsche", model: "911" }, { yearStart: 2000, yearEnd: 2020, make: "Honda", model: "VFR800" }, { yearStart: 1940, yearEnd: 1940, make: "Ford", model: "F-1" }, { yearStart: 0, yearEnd: 0, make: "Ferrari", model: "" }];
    expect({ titles: ["1986 Porsche 911 Carrera — Lot 42", "1995 BMW M3"].map(splitLotTitle), dates: [formatSaleDate("2026-12-15"), saleNote("1986 Porsche 911 — Lot 42", "2026-12-15"), saleNote("1986 Porsche 911", null)], contexts: cars.map((car) => ({ era: eraOf(car), decades: decadesSpanned(car), segment: segmentOf(car), collector: isCollectorCar(car), country: countryOf(car.make), description: describeContext(car) })) }).toMatchSnapshot();
  });
});
