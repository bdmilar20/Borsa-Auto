import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import type { MarketModel } from "@/lib/marketModel";
import { starterWatchlist, topMakes } from "./starter";
import { answersFromPreferences, answersToPatch, toggleEra } from "./answers";
import { DEFAULT_PREFERENCES } from "@/lib/preferences";

const NOW = Date.UTC(2026, 11, 1);
const model = (id: string, make: string, price: number, volume: number, years: [number, number] = [1990, 1995]): MarketModel => ({
  id,
  make,
  model: id.split("/")[1],
  yearStart: years[0],
  yearEnd: years[1],
  avgPrice: price,
  auctionVolume: volume,
  totalSales: volume * 3,
  lastSaleDate: "2026-11-20",
  priceHistory: [price, price],
  monthLabels: ["Oct 2026", "Nov 2026"],
});

const models = [
  model("porsche/911", "Porsche", 90_000, 120),
  model("porsche/944", "Porsche", 20_000, 80),
  model("bmw/m3", "BMW", 60_000, 150),
  model("honda/s2000", "Honda", 30_000, 90),
  model("ferrari/348", "Ferrari", 110_000, 30),
  model("ford/gt", "Ford", 450_000, 6, [2005, 2006]),
  model("dead/car", "Dead", 10_000, 0),
];

describe("starterWatchlist", () => {
  it("puts followed makes inside the budget first", () => {
    const list = starterWatchlist(models, { makes: ["Porsche"], eras: [], budget: "under-25k" }, 3, NOW);
    expect(list[0].id).toBe("porsche/944");
    expect(list[1].id).toBe("porsche/911");
  });

  it("without answers falls back to liquid models and skips unsold ones", () => {
    const list = starterWatchlist(models, { makes: [], eras: [], budget: null }, 6, NOW);
    expect(list).toHaveLength(6);
    expect(list.map((m) => m.id)).not.toContain("dead/car");
    // Dollar volume: 120 x $90k beats 150 x $60k.
    expect(list[0].id).toBe("porsche/911");
  });

  it("honours era interests and never repeats a model", () => {
    const list = starterWatchlist(models, { makes: [], eras: ["2000s"], budget: null }, 6, NOW);
    expect(list[0].id).toBe("ford/gt");
    expect(new Set(list.map((m) => m.id)).size).toBe(list.length);
  });

  it("ranks makes by 12-month volume", () => {
    expect(topMakes(models, 2)).toEqual(["Porsche", "BMW"]);
  });
});

describe("answers", () => {
  it("toggles a multi-decade era as one", () => {
    const on = toggleEra([], ["2010s", "2020s"]);
    expect(on).toEqual(["2010s", "2020s"]);
    expect(toggleEra(on, ["2010s", "2020s"])).toEqual([]);
  });

  it("round-trips through preferences", () => {
    const patch = answersToPatch({
      uses: ["buying"],
      makes: ["Porsche"],
      eras: ["1980s"],
      owns: "yes",
      owned: [{ slug: "porsche/911", year: 1987 }],
      budget: "75-200k",
    });
    const back = answersFromPreferences({ ...DEFAULT_PREFERENCES, ...patch });
    expect(back.owned).toEqual([{ slug: "porsche/911", year: 1987 }]);
    expect(back.budget).toBe("75-200k");
  });
});
