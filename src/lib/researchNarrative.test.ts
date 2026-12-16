import { describe, expect, it } from "vitest";
import { briefNarrative, movement, withArticle, type NarrativeFacts } from "./researchNarrative";
import { defined } from "@/test/defined";

const base: NarrativeFacts = {
  subject: "Porsche",
  period: "ttm",
  asOfLabel: "November 2026",
  index: { name: "Porsche index", reliable: true, level: 130, change1y: 4.25, change5y: 18.04 },
  sold: 4085,
  soldChange: 13.19,
  sellThrough: 79.6,
  priorSellThrough: 83.1,
  median: 60000,
  medianChange: 12.15,
  topSale: { name: "1973 Porsche 911 Carrera RS 2.7", price: 1_210_000 },
  gainer: { name: "Porsche 997 GT3", change: 22.4 },
  loser: { name: "Porsche Boxster", change: -9.06 },
  moverWindow: "the year",
};

describe("movement", () => {
  it("names a direction outside the flat band and rounds to one decimal", () => {
    expect(movement(4.25)).toBe("up 4.3%");
    expect(movement(-3.14)).toBe("down 3.1%");
  });

  it("calls anything under half a percent little changed", () => {
    expect(movement(0.49)).toBe("little changed");
    expect(movement(-0.3)).toBe("little changed");
    expect(movement(0)).toBe("little changed");
  });
});

describe("withArticle", () => {
  it("picks the article by sound", () => {
    expect(withArticle("1973 Porsche 911")).toBe("a 1973 Porsche 911");
    expect(withArticle("Aston Martin DB5")).toBe("an Aston Martin DB5");
    expect(withArticle("1898 Panhard")).toBe("an 1898 Panhard");
    expect(withArticle("Ferrari F40")).toBe("a Ferrari F40");
  });
});

describe("briefNarrative", () => {
  it("writes four sentences from a full set of facts, every figure from the input", () => {
    const s = briefNarrative(base);
    expect(s).toHaveLength(4);
    expect(s[0]).toBe(
      "The Porsche index stood at 130.00 in November 2026, up 4.3% over the year and up 18.0% over five years.",
    );
    expect(s[1]).toBe(
      "4,085 cars sold in the twelve months to November 2026, 13.2% more than the year before, and 80% of lots offered found a buyer (83% a year earlier).",
    );
    expect(s[2]).toBe(
      "The median sale was $60,000, up 12.2% on the year before; the top sale was a 1973 Porsche 911 Carrera RS 2.7 at $1,210,000.",
    );
    expect(s[3]).toBe(
      "Among models with enough sales to measure, the Porsche 997 GT3 rose most (+22.4%) and the Porsche Boxster fell most (−9.1%) over the year.",
    );
  });

  it("never quotes a thin index; it says why instead", () => {
    const s = briefNarrative({
      ...base,
      subject: "Volkswagen",
      index: { name: "Volkswagen index", reliable: false, level: 32.31, change1y: -30.2, change5y: null },
    });
    expect(s[0]).toBe(
      "Too few Volkswagen models sell often enough each month for a stable index, so this brief reports sales and prices only.",
    );
    expect(s.join(" ")).not.toContain("32.31");
    expect(s.join(" ")).not.toContain("30.2");
  });

  it("leaves out the index sentence when the scope has no index", () => {
    const s = briefNarrative({ ...base, index: null });
    expect(s).toHaveLength(3);
    expect(s[0]).toMatch(/^4,085 cars sold/);
  });

  it("drops the five-year clause when the history is shorter than five years", () => {
    const s = briefNarrative({ ...base, index: { ...defined(base.index), change5y: null } });
    expect(s[0]).toBe("The Porsche index stood at 130.00 in November 2026, up 4.3% over the year.");
  });

  it("makes no comparison when the prior period was too thin to compare", () => {
    const s = briefNarrative({ ...base, soldChange: null, medianChange: null });
    expect(s[1]).toBe(
      "4,085 cars sold in the twelve months to November 2026, and 80% of lots offered found a buyer.",
    );
    expect(s[2]).toBe(
      "The median sale was $60,000; the top sale was a 1973 Porsche 911 Carrera RS 2.7 at $1,210,000.",
    );
  });

  it("describes near-zero changes as flat rather than as a direction", () => {
    const s = briefNarrative({ ...base, soldChange: 0.4, medianChange: -0.2 });
    expect(s[1]).toContain("about as many as the year before");
    expect(s[2]).toContain("little changed on the year before");
  });

  it("says fewer when volume fell", () => {
    expect(briefNarrative({ ...base, soldChange: -7.5 })[1]).toContain("7.5% fewer than the year before");
  });

  it("names only a riser when nothing fell, and only a faller when nothing rose", () => {
    expect(briefNarrative({ ...base, loser: null })[3]).toBe(
      "Among models with enough sales to measure, the Porsche 997 GT3 rose most (+22.4%) over the year, and none fell.",
    );
    expect(briefNarrative({ ...base, gainer: null })[3]).toBe(
      "Among models with enough sales to measure, the Porsche Boxster fell most (−9.1%) over the year, and none rose.",
    );
  });

  it("refuses to call a model a riser on a negative change", () => {
    const s = briefNarrative({ ...base, gainer: { name: "X", change: -2 }, loser: null });
    expect(s).toHaveLength(3);
  });

  it("writes the monthly brief against the same month a year earlier", () => {
    const s = briefNarrative({
      ...base,
      subject: "the collector car market",
      period: "month",
      priorLabel: "November 2025",
      index: { name: "Borsa Collector Car Index", reliable: true, level: 92.26, change1y: 2.99, change5y: -29.97 },
      sold: 3189,
      soldChange: 22.7,
      sellThrough: 76.9,
      priorSellThrough: 83.2,
      median: 24000,
      medianChange: 4.35,
      moverWindow: "the year to November 2026",
    });
    expect(s[0]).toBe(
      "The Borsa Collector Car Index stood at 92.26 in November 2026, up 3.0% over the year and down 30.0% over five years.",
    );
    expect(s[1]).toBe(
      "3,189 cars sold in November 2026, 22.7% more than November 2025, and 77% of lots offered found a buyer (83% in November 2025).",
    );
    expect(s[2]).toContain("up 4.3% on November 2025");
    expect(s[3]).toContain("over the year to November 2026");
  });

  it("says only that nothing sold when the period is empty", () => {
    expect(briefNarrative({ ...base, subject: "the collector car market", sold: 0 })).toEqual([
      "The collector car market recorded no sales in the twelve months to November 2026.",
    ]);
  });

  it("never exceeds four sentences", () => {
    expect(briefNarrative(base).length).toBeLessThanOrEqual(4);
  });
});
