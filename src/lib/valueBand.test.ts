import { MIN_BAND_SALES, valueBand } from "./valueBand";
import { defined } from "@/test/defined";

const NOW = Date.UTC(2026, 11, 10);
const sale = (soldPrice: number, soldDate = "2026-06-01", outcome: "sold" | "bid_to" = "sold") => ({
  soldPrice,
  soldDate,
  outcome,
});

describe("valueBand", () => {
  it("needs enough sold results inside the window", () => {
    const few = Array.from({ length: MIN_BAND_SALES - 1 }, (_, i) => sale(100 + i));
    expect(valueBand(few, NOW)).toBeNull();
    const withBids = [...few, sale(500, "2026-06-01", "bid_to")];
    expect(valueBand(withBids, NOW)).toBeNull();
    const withOld = [...few, sale(500, "2023-01-01")];
    expect(valueBand(withOld, NOW)).toBeNull();
  });

  it("returns ordered percentiles of the sold prices", () => {
    const band = defined(valueBand([100, 200, 300, 400, 500, 600, 700, 800, 900, 1000].map((p) => sale(p)), NOW));
    expect(band.count).toBe(10);
    expect(band.p10).toBeLessThan(band.p25);
    expect(band.p25).toBeLessThan(band.p75);
    expect(band.p75).toBeLessThan(band.p90);
  });
});
