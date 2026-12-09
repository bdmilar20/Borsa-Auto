import { describe, expect, it } from "vitest";
import { matchesQuery } from "@/lib/modelSearch";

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
