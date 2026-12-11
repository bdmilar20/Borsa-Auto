/**
 * Paired definitions: rules that exist once in SQL (computing the data) and once
 * in TypeScript (describing or filtering it). Each test reads the newest
 * migration that defines the SQL half and checks it against the app's half, so
 * a change to one side fails CI until the other follows. The make → country
 * pair is checked in marketIndexes.test.ts. Listed in docs/PROJECT.md →
 * Operational gotchas.
 */
import { describe, expect, it } from "vitest";
import {
  BMW_BIKE,
  CAR_MODELS_BY_MAKE,
  FLEET_VAN_WORDS,
  NON_CAR_MAKES,
  NON_CAR_MODELS,
  TRIUMPH_BIKE_WORDS,
  isCollectorCar,
} from "@/lib/carContext";
import { INDEX_PARAMS } from "@/lib/collectorIndex";
import { STAGES } from "@/lib/dataQuality";
import { functionBody, latestDefinition, stringLiterals } from "@/test/migrations";

/** `name as alias` pairs of a one-row `select`, e.g. the index's `params` CTE. */
function selectColumns(sql: string): Record<string, string> {
  return Object.fromEntries(
    [...sql.matchAll(/^\s*(?:select\s+)?(.+?)\s+as\s+(\w+),?\s*$/gim)].map(([, value, alias]) => [alias, value.trim()]),
  );
}

/** The words of a `\m(a|b|c)\M` alternation in a regex literal. */
const alternation = (re: string) => {
  const m = re.match(/\((.+)\)/);
  if (!m) throw new Error(`No alternation in ${re}`);
  return m[1].split("|");
};

const sorted = (xs: Iterable<string>) => [...xs].sort();

describe("collector_index_segments matches INDEX_PARAMS", () => {
  const { file, sql } = latestDefinition("create materialized view public.collector_index_segments as");
  const view = sql.slice(0, sql.indexOf(";"));
  const params = selectColumns(view.slice(view.indexOf("with params as ("), view.indexOf("),")));

  it(`reads the params CTE (${file})`, () => {
    expect(Object.keys(params)).toEqual(
      expect.arrayContaining(["base_month", "min_window_sales", "min_constituents_market", "min_relative", "max_relative"]),
    );
  });

  it("base month", () => expect(params.base_month).toBe(`date '${INDEX_PARAMS.baseMonth}'`));
  it("minimum sales per window", () => expect(Number(params.min_window_sales)).toBe(INDEX_PARAMS.minWindowSales));
  it("minimum constituents (Market)", () => expect(Number(params.min_constituents_market)).toBe(INDEX_PARAMS.minConstituents));
  it("relative bounds", () => {
    expect(parseFloat(params.min_relative)).toBe(INDEX_PARAMS.minRelative);
    expect(parseFloat(params.max_relative)).toBe(INDEX_PARAMS.maxRelative);
  });

  it("rolling window length", () => {
    // Each sale feeds its own month and the next windowMonths - 1.
    const [, last] = view.match(/generate_series\(0,\s*(\d+)\)\s+o\b/) ?? [];
    expect(Number(last) + 1).toBe(INDEX_PARAMS.windowMonths);
  });

  it("weighting window", () => {
    const [, months] = view.match(/mc\.sale_month\s*>=\s*\(pa\.month_start - interval '(\d+) months'\)/) ?? [];
    expect(Number(months)).toBe(INDEX_PARAMS.weightMonths);
  });

  it("base level", () => {
    const [, base] = view.match(/round\(\((\d+) \* exp\(sum\(ln\(link\)\)/) ?? [];
    expect(Number(base)).toBe(INDEX_PARAMS.baseLevel);
  });
});

/** The /data page measures the index's guards with a copy of its rules. */
describe("data_quality_metrics uses the index's rules", () => {
  const { file, sql } = latestDefinition("create materialized view public.data_quality_metrics as");
  const view = sql.slice(0, sql.indexOf(";"));

  it(`rolling window (${file})`, () => {
    const [, last] = view.match(/generate_series\(0,\s*(\d+)\)/) ?? [];
    expect(Number(last) + 1).toBe(INDEX_PARAMS.windowMonths);
  });
  it("minimum sales per window", () => {
    expect(view).toContain(`c.n >= ${INDEX_PARAMS.minWindowSales} and p.n >= ${INDEX_PARAMS.minWindowSales}`);
  });
  it("base month", () => expect(view).toContain(`c.month_start > date '${INDEX_PARAMS.baseMonth}'`));
  it("relative bounds", () => {
    expect(view).toContain(`relative < ${INDEX_PARAMS.minRelative} or relative > ${INDEX_PARAMS.maxRelative}`);
  });
});

describe("is_collector_car matches isCollectorCar", () => {
  const { file, sql } = latestDefinition("create or replace function public.is_collector_car(");
  const body = functionBody(sql);
  const clause = (start: RegExp) => {
    const line = body.split("\n").find((l) => start.test(l));
    if (!line) throw new Error(`No clause ${start} in ${file}`);
    return line;
  };
  const regexOf = (line: string) => stringLiterals(line.slice(line.indexOf("~*")))[0] ?? "";

  it(`deny-listed makes (${file})`, () => {
    const list = body.slice(body.indexOf("when lower(make) in ("), body.indexOf(") then false"));
    expect(sorted(stringLiterals(list))).toEqual(sorted(NON_CAR_MAKES));
  });

  it("farm and heavy-truck models", () => {
    expect(regexOf(clause(/when model ~\*/))).toBe(NON_CAR_MODELS.source);
  });

  it("Honda and Suzuki car lines", () => {
    const line = clause(/lower\(make\) in \('honda','suzuki'\)/);
    // SQL keeps one list for both makes; the app keeps one per make.
    expect(sorted(alternation(regexOf(line)))).toEqual(sorted(Object.values(CAR_MODELS_BY_MAKE).flat()));
    expect(sorted(stringLiterals(line.slice(0, line.indexOf("then"))))).toEqual(sorted(Object.keys(CAR_MODELS_BY_MAKE)));
  });

  it("Triumph bike lines", () => {
    expect(sorted(alternation(regexOf(clause(/lower\(make\) = 'triumph'/))))).toEqual(sorted(TRIUMPH_BIKE_WORDS));
  });

  it("BMW bike series", () => {
    // Postgres spells the end-of-word boundary \M; JavaScript has only \b.
    expect(regexOf(clause(/lower\(make\) = 'bmw'/)).replace(/\\M/g, "\\b")).toBe(BMW_BIKE.source);
  });

  /**
   * App-only rules. The SQL comment says the modern-work-truck rule is not
   * ported (it needs a production-year midpoint the index does not carry). The
   * fleet-van rule is not ported either and the comment does not say so: the
   * index prices a Sprinter or a Transit that the app hides from lists.
   */
  it.each([
    ["Mercedes-Benz", "Sprinter", 2015],
    ["Ford", "F-150", 2015],
  ])("%s %s is an app-only exclusion", (make, model, year) => {
    expect(isCollectorCar({ make, model, yearStart: year, yearEnd: year })).toBe(false);
    expect(body).not.toMatch(new RegExp(model, "i"));
  });

  it("the fleet-van words are app-only", () => {
    for (const word of FLEET_VAN_WORDS) expect(body).not.toContain(`'${word}'`);
  });
});

/**
 * is_comparable_sale says whether a title is a stock example;
 * comparable_exclusion_reason says why not. The /data page counts rows where
 * they disagree, but only after the hourly refresh; this catches it in CI.
 */
describe("comparable_exclusion_reason uses is_comparable_sale's patterns", () => {
  const sale = latestDefinition("create or replace function public.is_comparable_sale(");
  const reason = latestDefinition("create or replace function public.comparable_exclusion_reason(");
  const patterns = (body: string) => sorted([...body.matchAll(/t !?~\* ('(?:[^']|'')*')/g)].map(([, p]) => p));
  const reasons = [...functionBody(reason.sql).matchAll(/then '([a-z_]+)'/g)].map(([, r]) => r);

  it(`same patterns (${sale.file} ↔ ${reason.file})`, () => {
    expect(patterns(functionBody(reason.sql))).toEqual(patterns(functionBody(sale.sql)));
  });

  it("names the reasons the /data funnel shows", () => {
    expect(reasons).toEqual(["replica", "project", "modified", "race"]);
    expect(STAGES.map((s) => s.stage)).toEqual(expect.arrayContaining(reasons));
  });
});

describe("data_quality_cells stages match STAGES", () => {
  const { file, sql } = latestDefinition("create materialized view public.data_quality_cells as");
  const classify = sql.slice(sql.indexOf("case"), sql.indexOf("end as stage"));
  const reason = functionBody(latestDefinition("create or replace function public.comparable_exclusion_reason(").sql);
  // In classification order, with the reason function's stages where it is called.
  const sqlStages = stringLiterals(classify)
    .filter((s) => /^[a-z_]+$/.test(s) && !["bid_to", "sold"].includes(s));
  const reasonStages = [...reason.matchAll(/then '([a-z_]+)'/g)].map(([, s]) => s);
  const ordered = [
    ...sqlStages.slice(0, sqlStages.indexOf("index")),
    ...reasonStages,
    ...sqlStages.slice(sqlStages.indexOf("index")),
  ];

  it(`every stage, first match first (${file})`, () => {
    const app = STAGES.map((s) => s.stage);
    // The last two are one either/or, written index-first in SQL.
    expect(app.slice(0, -2)).toEqual(ordered.slice(0, -2));
    expect(sorted(app.slice(-2))).toEqual(sorted(ordered.slice(-2)));
  });
});
