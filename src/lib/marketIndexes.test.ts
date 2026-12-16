import { describe, expect, it } from "vitest";
import { countryOf } from "@/lib/carContext";
import { REGION_BY_MAKE, regionOf } from "@/lib/marketIndexes";
import { latestDefinition } from "@/test/migrations";

const REGIONS = ["German", "Italian", "British", "Japanese", "American"];

describe("regionOf", () => {
  it.each([
    ["Porsche", "German"],
    ["Mercedes-Benz", "German"],
    ["Alfa Romeo", "Italian"],
    ["De Tomaso", "Italian"],
    ["Austin-Healey", "British"],
    ["Rolls-Royce", "British"],
    ["Datsun", "Japanese"],
    ["AM General", "American"],
    ["DeLorean", "American"],
  ])("maps %s to %s", (make, region) => {
    expect(regionOf(make)).toBe(region);
  });

  it.each([
    ["Volvo", "a make outside the five index regions"],
    ["Yugo", "a make nobody mapped"],
    ["", "an empty make"],
  ])("leaves %s unmapped (%s)", (make) => {
    expect(regionOf(make)).toBeUndefined();
  });

  it("matches BaT's display spelling exactly, not a folded form", () => {
    expect(regionOf("porsche")).toBeUndefined();
    expect(regionOf("Mercedes Benz")).toBeUndefined();
  });
});

describe("index_make_country matches the app's country table", () => {
  const { sql: view } = latestDefinition("create or replace view public.index_make_country");
  const body = view.slice(0, view.indexOf(") as t(make, country)"));
  const pairs = [...body.matchAll(/\('([^']+)','([^']+)'\)/g)].map(([, make, country]) => [make, country]);

  it("parses the view", () => {
    expect(pairs.length).toBeGreaterThan(50);
  });

  it("uses only the five index regions", () => {
    expect(new Set(pairs.map(([, country]) => country))).toEqual(new Set(REGIONS));
  });

  it.each(pairs)("%s is %s in the app too", (make, country) => {
    expect(countryOf(make)).toBe(country);
  });

  const inView = new Map(pairs.map(([make, country]) => [make, country]));
  const appMakes = Object.entries(REGION_BY_MAKE);
  it.each(appMakes)("%s (%s in the app) is in the view", (make, country) => {
    expect(inView.get(make)).toBe(country);
  });
});
