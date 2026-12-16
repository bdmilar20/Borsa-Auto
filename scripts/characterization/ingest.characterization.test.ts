import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { parseListingsPage, toAuctionRow, parseMileage, splitMakeModel, decodeEntities } from "../ingest/bat";
import { parseLivePayload, makeFromUrl, slugifyMake, toLiveRow } from "../ingest/live";
import { matches, validItems, isNumber, nullable, either, isString } from "../ingest/shape";
import { parseCarsAndBidsExport } from "../ingest/cars-and-bids";
import { daysSince, isStale, maxDaysFromEnv, dailyIngestOverdue, formatSummary } from "../ingest/runlog";
import { parseRetryAfter, retryDelayMs, fetchWithRetry } from "../ingest/http";

const fixture = (name: string) => readFileSync(join(process.cwd(), "scripts/ingest/fixtures", name), "utf8");
const now = Date.parse("2026-12-15T12:00:00Z");

describe("ingest money paths", () => {
  it("freezes captured BaT parsing and row mapping", () => {
    const body = JSON.parse(fixture("bat-listings-filter.json")) as { items: Record<string, unknown>[] };
    const page = parseListingsPage(body);
    const rows = page.items.map((item) => toAuctionRow(item, null));
    expect({ page: { received: page.received, ids: page.items.map((item) => item.id) }, rows, mileage: ["34k-Mile 1995 Porsche", "2.5k miles", "no odometer"].map(parseMileage), split: splitMakeModel("Mercedes-Benz 300SL Roadster", "mercedes-benz"), entities: decodeEntities("911&nbsp;Turbo &#x2013; &#8220;S&#8221;") }).toMatchSnapshot();
  });

  it("freezes live fixture parsing and URL/name normalization", () => {
    const items = parseLivePayload(fixture("bat-auctions-page.html"));
    const makes = new Map([["land-rover", "Land Rover"], ["land", "Land"]]);
    const rows = items.map((item) => toLiveRow(item, makes, new Date("2026-12-15T12:00:00Z")));
    expect({ count: items.length, rows, makes: [makeFromUrl("https://x/2019-land-rover-defender-1/", makes), makeFromUrl("https://x/2020-unknown-x/", makes)], slugs: [slugifyMake("Mercedes-Benz"), slugifyMake("Alfa Romeo")], shape: [matches({ value: 3 }, { value: isNumber }), matches({ value: "3" }, { value: isNumber })] }).toMatchSnapshot();
  });

  it("freezes shape validation, Cars and Bids normalization, and runlog decisions", () => {
    const ndjson = [
      JSON.stringify({ url: "https://carsandbids.com/auctions/abc/1990-porsche", title: "1990 Porsche", make: "Porsche", model: "911", year: 1990, ended_on: "2026-12-14", outcome: "sold", amount_usd: 50_000, has_reserve: false, bid_count: 20, mileage: 42_000 }),
      JSON.stringify({ url: "https://carsandbids.com/auctions/abc/1990-porsche/", title: "1990 Porsche", make: "Porsche", model: "911", year: 1990, ended_on: "2026-12-14", outcome: "sold", amount_usd: 50_000, has_reserve: false, bid_count: 20, mileage: 42_000 }),
    ].join("\n");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const valid = validItems([{ value: 1 }, { value: "bad" }], { value: isNumber }, "fixture");
    const result = { cnb: parseCarsAndBidsExport(ndjson), validation: valid, nullable: nullable(isString)(null), either: either(isNumber, isString)("x"), runlog: { days: daysSince("2026-12-14", new Date("2026-12-15T12:00:00Z")), stale: isStale("2026-12-10", new Date("2026-12-15T12:00:00Z"), 3), env: maxDaysFromEnv("MISSING", 7, {}), overdue: dailyIngestOverdue(null, null, new Date("2026-12-15T12:00:00Z")), summary: formatSummary({ job: "daily", status: "succeeded", startedAt: new Date("2026-12-15T10:00:00Z"), finishedAt: new Date("2026-12-15T10:01:00Z"), inserted: 3, skipped: 1, removed: 0, latestAuctionDate: "2026-12-14" }) } };
    warn.mockRestore();
    expect(result).toMatchSnapshot();
  });

  it("freezes retry timing and injected-sleep behavior", async () => {
    const responses = [new Response("busy", { status: 503 }), new Response("busy", { status: 429, headers: { "Retry-After": "2" } }), new Response("ok", { status: 200 })];
    const sleeps: number[] = [];
    const fetchImpl = vi.fn(async () => responses.shift() ?? new Response("exhausted", { status: 599 }));
    const result = await fetchWithRetry("https://example.test", {}, { attempts: 3, baseDelayMs: 100, maxDelayMs: 500, random: () => 0.5, fetchImpl, sleep: async (ms) => { sleeps.push(ms); } });
    expect({ retryAfter: [parseRetryAfter("2", now), parseRetryAfter("Wed, 15 Dec 2026 12:00:02 GMT", now), parseRetryAfter("nope", now)], delays: [retryDelayMs(1, null, { baseDelayMs: 100, random: () => 0.5 }), retryDelayMs(2, 900, { maxDelayMs: 500 })], status: result.status, calls: fetchImpl.mock.calls.length, sleeps }).toMatchSnapshot();
  });
});
