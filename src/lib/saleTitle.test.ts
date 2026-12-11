import { describe, expect, it } from "vitest";
import { formatSaleDate, saleNote, splitLotTitle } from "./saleTitle";

describe("splitLotTitle", () => {
  it("moves a milestone lot number out of the title, without its comma", () => {
    expect(splitLotTitle("Lot #250,000: 1985 Ferrari 288 GTO")).toEqual({ name: "1985 Ferrari 288 GTO", lot: "250000" });
    expect(splitLotTitle("Lot #3000: BaT’s 1968 Porsche 911")).toEqual({ name: "BaT’s 1968 Porsche 911", lot: "3000" });
  });

  it("leaves ordinary titles alone", () => {
    expect(splitLotTitle("Fayence Yellow 2005 Porsche Carrera GT")).toEqual({ name: "Fayence Yellow 2005 Porsche Carrera GT", lot: null });
  });
});

describe("saleNote", () => {
  it("leads with the car, then the sale date, then the lot", () => {
    expect(saleNote("Lot #250,000: 1985 Ferrari 288 GTO", "2026-07-07")).toBe("1985 Ferrari 288 GTO · Jul 7, 2026 · lot 250000");
    expect(saleNote("2022 Bugatti Chiron Super Sport", null)).toBe("2022 Bugatti Chiron Super Sport");
  });

  it("reads the date as a calendar date in every time zone", () => {
    expect(formatSaleDate("2026-01-01")).toBe("Jan 1, 2026");
  });
});
