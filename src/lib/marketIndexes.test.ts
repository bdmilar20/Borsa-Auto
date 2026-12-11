import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { countryOf } from "@/lib/carContext";
import { REGION_BY_MAKE, regionOf } from "@/lib/marketIndexes";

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
    // Keys are BaT's make names; callers pass them through unchanged.
    expect(regionOf("porsche")).toBeUndefined();
    expect(regionOf("Mercedes Benz")).toBeUndefined();
  });
});

/**
 * `index_make_country` (Postgres) builds the regional indexes; `regionOf` labels
 * car and brand pages. If they disagree, a car page can call a make German while
 * its sales feed a different regional index.
 */
describe("index_make_country matches the app's country table", () => {
  // The view as it stands: the newest migration that (re)defines it.
  const dir = path.resolve(__dirname, "../../supabase/migrations");
  const DEFINES = "create or replace view public.index_make_country";
  const sql = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => readFileSync(path.join(dir, f), "utf8"))
    .filter((text) => text.includes(DEFINES))
    .slice(-1)[0] as string;
  const view = sql.slice(sql.indexOf(DEFINES));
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

  // The other direction: REGION_BY_MAKE is the app's copy of this view, so a
  // make there but not here would be labelled with a regional index its sales
  // never feed. (carContext's EXTRA_COUNTRY labels makes outside the indexes
  // on purpose and is not checked.)
  const inView = new Map(pairs.map(([make, country]) => [make, country]));
  const appMakes = Object.entries(REGION_BY_MAKE);
  it.each(appMakes)("%s (%s in the app) is in the view", (make, country) => {
    expect(inView.get(make)).toBe(country);
  });
});
