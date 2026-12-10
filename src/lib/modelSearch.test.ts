import { describe, expect, it } from "vitest";
import { fold, matchesQuery, tokenMatches } from "@/lib/modelSearch";

const car = { make: "Porsche", model: "911 Carrera", yearStart: 1984, yearEnd: 1989 };

describe("matchesQuery", () => {
  it("matches every token against make and model, in any order", () => {
    expect(matchesQuery(car, "porsche 911")).toBe(true);
    expect(matchesQuery(car, "carrera porsche")).toBe(true);
    expect(matchesQuery(car, "porsche 944")).toBe(false);
  });

  it("matches a year inside the production run", () => {
    expect(matchesQuery(car, "911 1987")).toBe(true);
    expect(matchesQuery(car, "911 1995")).toBe(false);
  });

  it("matches everything for an empty query", () => {
    expect(matchesQuery(car, "  ")).toBe(true);
  });
});

describe("tokenMatches", () => {
  it("ignores accents both ways", () => {
    expect(tokenMatches("Lamborghini Sián FKP 37", "sian")).toBe(true);
    expect(tokenMatches("Lamborghini Murcielago", "murciélago")).toBe(true);
  });

  it("finds a variant by its own name", () => {
    expect(tokenMatches("Lamborghini Aventador SVJ", "svj")).toBe(true);
  });

  it("ignores spaces and hyphens inside a name", () => {
    expect(tokenMatches("Ferrari F12tdf", "f12-tdf")).toBe(true);
    expect(matchesQuery({ make: "Ferrari", model: "F12tdf", yearStart: 2016, yearEnd: 2017 }, "f12 tdf")).toBe(true);
  });

  it("forgives one typo in a word of four letters or more", () => {
    expect(tokenMatches("Lamborghini Sián FKP 37", "sion")).toBe(true);
    expect(tokenMatches("Lamborghini Aventador", "aventdor")).toBe(true);
  });

  it("never fuzzes short tokens or numbers", () => {
    expect(tokenMatches("Lamborghini Aventador SVJ", "svx")).toBe(false);
    expect(tokenMatches("BMW 2002", "2003")).toBe(false);
    expect(tokenMatches("BMW 2002", "2002")).toBe(true);
  });
});

describe("fold", () => {
  it.for([
    ["Sián", "sian"],
    ["Murciélago", "murcielago"],
    ["Citroën", "citroen"],
    ["Škoda", "skoda"],
    ["MÜLLER", "muller"],
    ["911 GT3 RS", "911 gt3 rs"],
  ] as const)("%s → %s", ([input, expected]) => {
    expect(fold(input)).toBe(expected);
  });
});

describe("tokenMatches, table-driven", () => {
  it.for([
    // Accents and case, both directions.
    { name: "Citroën DS", token: "citroen", match: true, why: "accent typed without it" },
    { name: "Citroen DS", token: "CITROËN", match: true, why: "accent and case on the query side" },
    // Spacing and punctuation inside a name.
    { name: "Lamborghini Aventador LP700-4", token: "lp7004", match: true, why: "hyphen dropped" },
    { name: "Mercedes-Benz 300SL", token: "300-sl", match: true, why: "hyphen added" },
    { name: "Mercedes-Benz 300SL", token: "benz", match: true, why: "plain substring" },
    // One edit is forgiven on letter-only tokens of four or more.
    { name: "Ferrari Testarossa", token: "testarosa", match: true, why: "deletion" },
    { name: "Ferrari Testarossa", token: "testarrossa", match: true, why: "insertion" },
    { name: "Ferrari Testarossa", token: "tesgarossa", match: true, why: "substitution" },
    { name: "Ferrari Testarossa", token: "tsetarossa", match: false, why: "transposition is two edits" },
    { name: "Ferrari Testarossa", token: "tostarosso", match: false, why: "two substitutions" },
    // No fuzz on short tokens, digits, or short words in the name.
    { name: "Porsche Boxster", token: "box", match: true, why: "substring of a longer word" },
    { name: "Ford GT", token: "gtx", match: false, why: "three-letter token is exact" },
    { name: "Porsche 964 Carrera", token: "965", match: false, why: "numbers are exact" },
    { name: "Porsche 992 GT3", token: "gt3r", match: false, why: "a token with digits is never fuzzed" },
    { name: "BMW M3", token: "bmwx", match: false, why: "words under four letters are never fuzzed" },
  ])("$token vs $name: $why", ({ name, token, match }) => {
    expect(tokenMatches(name, token)).toBe(match);
  });
});

describe("matchesQuery, year boundaries", () => {
  const sc = { make: "Porsche", model: "911 SC", yearStart: 1978, yearEnd: 1983 };

  it.for([
    { query: "911 1978", match: true, why: "first production year is inclusive" },
    { query: "911 1983", match: true, why: "last production year is inclusive" },
    { query: "911 1977", match: false, why: "a year before the run" },
    { query: "911 1984", match: false, why: "a year after the run" },
    { query: "1980", match: true, why: "a year alone" },
    { query: "porsche   sc", match: true, why: "repeated spaces" },
    { query: "porshe sc 1980", match: true, why: "a typo, a model word and a year together" },
    { query: "porsche 930", match: false, why: "every token must match" },
  ])("$query: $why", ({ query, match }) => {
    expect(matchesQuery(sc, query)).toBe(match);
  });

  it("prefers the name over the year for a four-digit token", () => {
    // "2002" is in the name, so it matches even though the run is 1968-1976.
    expect(matchesQuery({ make: "BMW", model: "2002", yearStart: 1968, yearEnd: 1976 }, "2002")).toBe(true);
  });
});
