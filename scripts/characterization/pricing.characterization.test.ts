import { describe, expect, it } from "vitest";
import { estimatePrice, formatEffect, hasOwnMileage, perDoubling, pctEffect, toModelDrivers, toPriceModelTerms, varies } from "@/lib/priceModel";
import { fillHistory, familyName, quantile, toMarketModel } from "@/lib/marketModel";
import { toCollectorIndex } from "@/lib/collectorIndex";
import { parseLevel, carryLevelsForward } from "@/lib/indexLevels";
import { toSegmentIndexes } from "@/lib/indexSegments";
import { regionOf } from "@/lib/marketIndexes";
import { changeBetween, changeOver, formatPct, formatUsd, formatUsdCompact, monthsIn, sharedDomain, toPercentChange, windowOf } from "@/lib/marketMetrics";
import { mileageBands, recentSales, sortSales, yearBreakdown } from "@/lib/comparables";
import { valueBand } from "@/lib/valueBand";
import { monthlySalesCounts, salesToMarkers, summarizeSales } from "@/lib/salesStats";
import { decodeOwned, gainLoss, parseMoney, portfolioSeries, totals } from "@/lib/garageMath";
import { filterToInterests, isMoverEligible, rankByRelevance } from "@/lib/relevance";
import type { AuctionSale, MarketModel } from "@/lib/marketModel";

const now = Date.parse("2026-12-15T12:00:00Z");
const sale = (id: number, date: string, price: number, outcome: AuctionSale["outcome"] = "sold", mileage: number | null = 42_000): AuctionSale => ({
  id, title: id === 2 ? null : `${1990 + id} Porsche 911`, year: 1990 + id, make: "Porsche", model: "911", soldPrice: price, soldDate: date, outcome, mileage, url: `https://example.test/${id}`,
});
const model = (overrides: Partial<MarketModel> = {}): MarketModel => ({
  id: "porsche/911", make: "Porsche", model: "911", yearStart: 1974, yearEnd: 1989, avgPrice: 100_000, auctionVolume: 18, totalSales: 80, lastSaleDate: "2026-12-01", priceHistory: [80_000, 90_000, 100_000], monthLabels: ["Oct 2026", "Nov 2026", "Dec 2026"], observed: [true, true, true], sampleSizes: [8, 6, 7], ...overrides,
});

describe("pricing money paths", () => {
  it("freezes displayed dollar formatting", () => {
    const values = [-1_250_000, -999, 0, 0.5, 999, 1_000, 12_345, 999_999, 1_000_000, 12_500_000];
    expect(values.map((v) => [v, formatUsd(v), formatUsdCompact(v)])).toMatchSnapshot();
  });

  it("freezes price model mapping, effects, thresholds, and estimate", () => {
    const terms = toPriceModelTerms([
      { term: "manual", coef: 0.12, se: 0.04, n: 20 }, { term: "model_year", coef: 0.03, se: 0.02, n: 50 },
      { term: "mileage", coef: -0.2, se: 0.1, n: 30 }, { term: "unknown", coef: 9, se: 1, n: 1 },
    ]);
    const drivers = toModelDrivers({ slug: "porsche/911", n_sales: 50, n_miles: 12, ref_miles: 40_000, mileage_raw: -0.3, mileage_elasticity: -0.2, share_manual: 0.6, share_one_owner: 0.2, share_long_owned: 0.1, share_no_reserve: 0.5, share_foreign_spec: 0.1, mean_year: 1985 });
    expect({ terms, drivers, estimate: drivers ? estimatePrice(100_000, terms, drivers, { miles: 80_000, year: 1988, flags: { manual: true } }) : null, effects: [pctEffect(0.12), perDoubling(-0.2), perDoubling(0.2), formatEffect(0.089), formatEffect(-0.12)], thresholds: [drivers ? hasOwnMileage(drivers) : null, varies(0.5, 10), varies(0.1, 50)] }).toMatchSnapshot();
  });

  it("freezes history, index, segments, and metric edge cases", () => {
    const levels = [{ level: null, published: false }, { level: 100, published: true }, { level: null, published: true }, { level: 110, published: true }];
    const rows = ["2026-02-01", "2026-01-01", "2026-03-01", "2026-04-01"].map((month, i) => ({ month_start: month, level: i === 1 ? "100.0" : i === 3 ? 110 : null, constituents: i + 8, window_sales: i * 2, published: i !== 2, provisional: i === 3 }));
    const segmentRows = rows.map((r) => ({ ...r, segment: "Market" }));
    expect({ parse: [null, "", "0", "12.5"].map(parseLevel), carried: carryLevelsForward(levels), history: fillHistory([null, 80_000, null, 95_000], "2026-01-01", [0, 6, 0, 7]), index: toCollectorIndex(rows), segments: toSegmentIndexes(segmentRows), regions: [regionOf("Porsche"), regionOf("Unknown")], metrics: { changes: [changeBetween(100, 90), changeBetween(0, 10), changeOver([100, 90, 110], 2)], windows: [windowOf([1, 2, 3], 1), windowOf([1, 2, 3], 99)], ytd: monthsIn("YTD", new Date("2026-03-15T00:00:00Z")), percent: toPercentChange([100, 90, 90]), domain: sharedDomain([[1, 9], [3, 7]]), pct: formatPct(-0.1234) } }).toMatchSnapshot();
  });

  it("freezes sales, bands, garage arithmetic, and relevance", () => {
    const sales = [sale(1, "2026-01-10", 50_000), sale(2, "2026-06-10", 100_000), sale(3, "2025-12-10", 75_000, "bid_to"), sale(4, "2024-01-01", 10_000, "sold", 0), sale(5, "2026-11-20", 125_000)];
    const holdings = [{ car: { purchasePrice: 60_000, purchaseDate: "2026-01-15" } as never, model: model() }, { car: { purchasePrice: null, purchaseDate: null } as never, model: model({ priceHistory: [50_000, 55_000], monthLabels: ["Jan 2026", "Feb 2026"] }) }];
    expect({ sorted: sortSales(sales, "price", "desc"), recent: recentSales(sales, now), bands: mileageBands(sales, 2), years: yearBreakdown(sales), value: valueBand(sales, now), stats: summarizeSales(sales, now), counts: monthlySalesCounts(sales), markers: salesToMarkers(sales), garage: { gain: gainLoss(100, 90), totals: totals(holdings), portfolio: portfolioSeries(holdings), refs: [decodeOwned("porsche/911@1978"), decodeOwned("porsche/911@bad")], money: ["$110,000", "12.5k", "0", "wat"].map(parseMoney) }, relevance: { ranked: rankByRelevance([model(), model({ id: "ford/gt", make: "Ford", model: "GT", auctionVolume: 12, yearStart: 2005, yearEnd: 2006, avgPrice: 600_000 })]), filtered: filterToInterests([model()], { makes: ["Porsche"], eras: [] }), eligible: isMoverEligible(model(), 12, 0.2) } }).toMatchSnapshot();
  });

  it("freezes model-family and quantile boundary behavior", () => {
    const variants = [model({ id: "porsche/911-turbo", model: "911 Turbo", avgPrice: 150_000, parentId: "porsche/911" }), model({ id: "porsche/911- carrera", model: "911 Carrera", avgPrice: 90_000, parentId: "porsche/911" })];
    expect({ familyName: [familyName("porsche/911", variants), familyName("porsche/unknown", [model({ model: "GT3 RS" })])], quantiles: [quantile([], 0.5), quantile([100, 10, 50], 0), quantile([100, 10, 50], 0.5), quantile([100, 10, 50], 1)], mapped: toMarketModel({ slug: "porsche/911", make: "Porsche", model: "911", year_min: null, year_max: null, sales_total: 2, sales_12m: 1, last_sale_date: null, first_month: "2026-01-01", monthly_median: [null, 100], monthly_count: [0, 5] }) }).toMatchSnapshot();
  });
});
