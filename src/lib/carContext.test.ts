import { describe as suite, expect, it } from "vitest";
import { countryOf, decadesSpanned, describe, eraOf, segmentOf } from "@/lib/carContext";

const car = (make: string, model: string, yearStart: number, yearEnd = yearStart) => ({
  make,
  model,
  yearStart,
  yearEnd,
});

suite("eraOf", () => {
  it("labels the run and buckets by the midpoint decade", () => {
    expect(eraOf(car("BMW", "E30 M3", 1986, 1991))).toEqual({ label: "1986–1991", decade: "1980s" });
  });
  it("collapses a single year and handles unknown years", () => {
    expect(eraOf(car("X", "Y", 1995)).label).toBe("1995");
    expect(eraOf(car("X", "Y", 0, 0))).toEqual({ label: "", decade: "Unknown" });
  });
  it("lists every decade spanned", () => {
    expect(decadesSpanned(car("X", "Y", 1988, 2003))).toEqual(["1980s", "1990s", "2000s"]);
  });
});

suite("segmentOf", () => {
  const cases: [string, string, number, number, string][] = [
    ["Porsche", "911", 1965, 1989, "Sports"],
    ["Mazda", "Miata", 1990, 1997, "Sports"],
    ["Aston Martin", "DB5", 1963, 1965, "GT"],
    ["Mercedes-Benz", "300SL", 1954, 1963, "GT"],
    ["Ferrari", "F40", 1987, 1992, "Exotic"],
    ["Ford", "GT", 2005, 2006, "Exotic"],
    ["Land Rover", "Defender 90", 1984, 1997, "SUV & 4x4"],
    ["Toyota", "Land Cruiser FJ40", 1960, 1983, "SUV & 4x4"],
    ["Ford", "F-100", 1953, 1979, "Truck"],
    ["International", "Harvester Pickup", 1961, 1975, "Truck"],
    ["Chevrolet", "Camaro Z28", 1967, 1969, "Muscle"],
    ["Dodge", "Challenger Hellcat", 2015, 2023, "Modern performance"],
    ["Porsche", "911 GT3", 2004, 2019, "Modern performance"],
    ["Packard", "Twelve", 1932, 1939, "Classic"],
    ["Buick", "Century", 1990, 1996, "Other"],
  ];
  it.each(cases)("%s %s %i-%i is %s", (make, model, a, b, want) => {
    expect(segmentOf(car(make, model, a, b))).toBe(want);
  });
});

suite("countryOf and describe", () => {
  it("reuses the region table and extends it", () => {
    expect(countryOf("Porsche")).toBe("German");
    expect(countryOf("Volvo")).toBe("Swedish");
    expect(countryOf("Nonexistent")).toBeUndefined();
  });
  it("builds a one-line context", () => {
    expect(describe(car("BMW", "E30 M3", 1986, 1991))).toBe("1986–1991 · Sports · German");
  });
});
