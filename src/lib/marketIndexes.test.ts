import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { countryOf } from "@/lib/carContext";
import { regionOf } from "@/lib/marketIndexes";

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
  const sql = readFileSync(
    path.resolve(__dirname, "../../supabase/migrations/20261209150000_index_segments.sql"),
    "utf8",
  );
  const view = sql.slice(sql.indexOf("create or replace view public.index_make_country"));
  const body = view.slice(0, view.indexOf(") as t(make, country)"));
  const pairs = [...body.matchAll(/\('([^']+)','([^']+)'\)/g)].map(([, make, country]) => [make, country]);

  it("parses the view", () => {
    expect(pairs.length).toBeGreaterThan(50);
  });

  it("uses only the five index regions", () => {
    expect(new Set(pairs.map(([, country]) => country))).toEqual(new Set(REGIONS));
  });

  /**
   * Drift this test found, kept visible rather than hidden: the view maps these
   * but the app has no country for them, so their car pages show none. Fixing
   * it means adding them to `REGION_BY_MAKE`; delete the entry when that lands.
   */
  const KNOWN_DRIFT = new Set(["International Harvester"]);

  it.each(pairs.filter(([make]) => !KNOWN_DRIFT.has(make)))("%s is %s in the app too", (make, country) => {
    expect(countryOf(make)).toBe(country);
  });

  it.each([...KNOWN_DRIFT])("%s is still missing from the app (remove from KNOWN_DRIFT once mapped)", (make) => {
    expect(countryOf(make)).toBeUndefined();
  });
});
