import { describe as suite, expect, it } from "vitest";
import { countryOf, isCollectorCar, decadesSpanned, describe, eraOf, segmentOf } from "@/lib/carContext";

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

describe("isCollectorCar", () => {
  const ok = (make: string, model: string, a = 1970, b = 1975) => isCollectorCar(car(make, model, a, b));

  it("drops motorcycle-only makes", () => {
    for (const make of ["Harley-Davidson", "Ducati", "Kawasaki", "Yamaha", "indian-motorcycles", "Vincent"]) {
      expect(ok(make, "Anything")).toBe(false);
    }
  });

  it("splits Honda, Suzuki, Triumph and BMW by model", () => {
    expect(ok("Honda", "CR & CRF", 1963, 2020)).toBe(false);
    expect(ok("Honda", "CB750 & CB750A")).toBe(false);
    expect(ok("Honda", "Gold Wing")).toBe(false);
    expect(ok("Honda", "ATV")).toBe(false);
    expect(ok("Honda", "AP1 S2000", 1999, 2003)).toBe(true);
    expect(ok("Honda", "CRX", 1984, 1991)).toBe(true);
    expect(ok("Honda", "Civic (1996-2000)", 1996, 2000)).toBe(true);
    expect(ok("Suzuki", "Hayabusa", 1999, 2020)).toBe(false);
    expect(ok("Suzuki", "Samurai", 1986, 1995)).toBe(true);
    expect(ok("Triumph", "Bonneville T120", 1957, 1966)).toBe(false);
    expect(ok("Triumph", "Tiger (1939-1973)", 1948, 1973)).toBe(false);
    expect(ok("Triumph", "TR6", 1968, 1976)).toBe(true);
    expect(ok("Triumph", "Spitfire", 1962, 1980)).toBe(true);
    expect(ok("BMW", "R100", 1976, 1996)).toBe(false);
    expect(ok("BMW", "R nineT", 2014, 2023)).toBe(false);
    expect(ok("BMW", "K75, K100, & K1100", 1985, 1996)).toBe(false);
    expect(ok("BMW", "2002", 1968, 1976)).toBe(true);
    expect(ok("BMW", "E30 M3", 1986, 1991)).toBe(true);
  });

  it("drops modern work trucks and fleet vans but not classics or special trucks", () => {
    expect(ok("Ford", "F-150 (2015-2020)", 2015, 2020)).toBe(false);
    expect(ok("Ford", "F-Series (1992-1997)", 1990, 1997)).toBe(false);
    expect(ok("Chevrolet", "Silverado K2XX (2014-2019)", 2014, 2021)).toBe(false);
    expect(ok("Mercedes-Benz", "Sprinter", 1997, 2025)).toBe(false);
    expect(ok("Ford", "Transit", 1968, 2024)).toBe(false);
    expect(ok("Ford", "F-Series (1967-1972)", 1967, 1980)).toBe(true);
    expect(ok("Chevrolet", "Advance Design Pickup (1947-1955)", 1947, 1955)).toBe(true);
    expect(ok("Ford", "F-150 Raptor", 2009, 2026)).toBe(true);
    expect(ok("Ford", "F-150 SVT Lightning", 1993, 2004)).toBe(true);
    expect(ok("Dodge", "Ram SRT-10 Pickup", 2004, 2006)).toBe(true);
    expect(ok("Toyota", "Tacoma (N1X0 1995-2005)", 1995, 2005)).toBe(true);
    expect(ok("Toyota", "Tundra (XK50 2007-2021)", 2007, 2021)).toBe(false);
    expect(ok("Volkswagen", "Vanagon", 1980, 1992)).toBe(true);
    expect(ok("International Harvester", "Scout II", 1961, 1980)).toBe(true);
  });

  it("keeps every car make as a collector car", () => {
    expect(ok("Porsche", "911")).toBe(true);
    expect(ok("Ferrari", "F40", 1987, 1992)).toBe(true);
  });
});
