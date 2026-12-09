import { describe, expect, it } from "vitest";
import { matchesQuery, tokenMatches } from "@/lib/modelSearch";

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
