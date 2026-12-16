import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MarketModel } from "@/lib/marketModel";
import BrandPage from "./BrandPage";

let models: MarketModel[];
vi.mock("@/lib/auctionsQueries", () => ({
  useMarketModels: () => ({ data: models }),
  useTopSales: () => ({}),
  useModelPhotos: () => ({}),
}));
vi.mock("@/lib/preferences", () => ({
  usePreferences: () => ({ preferences: {} }),
  toInterests: () => ({ makes: [], eras: [] }),
}));
vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/charts/StockChart", () => ({ default: () => null }));
vi.mock("@/components/shared/Sparkline", () => ({ default: () => null }));
vi.mock("@/components/shared/WatchStar", () => ({ default: () => null }));

function honda(model: string, avgPrice: number, auctionVolume = 10): MarketModel {
  return {
    id: `honda/${model}`, make: "Honda", model, yearStart: 2000, yearEnd: 2005,
    avgPrice, auctionVolume, totalSales: 30, lastSaleDate: null,
    priceHistory: [20000, avgPrice], monthLabels: ["Jan 2025", "Feb 2025"],
    sampleSizes: [10, auctionVolume],
  };
}

let root: Root;
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

function renderBrand(data: MarketModel[]) {
  models = data;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  root = createRoot(container);
  act(() => root.render(
    <MemoryRouter initialEntries={["/brand/honda"]}>
      <Routes><Route path="/brand/:make" element={<BrandPage />} /></Routes>
    </MemoryRouter>,
  ));
  return {
    rows: () => Array.from(container.querySelectorAll("tbody a"), link => link.textContent),
    median: Array.from(container.querySelectorAll("dt")).find(dt => dt.textContent === "Median of medians")?.nextElementSibling?.textContent,
    change: Array.from(container.querySelectorAll<HTMLButtonElement>("th button")).find(button => button.textContent === "Change"),
  };
}

describe("BrandPage", () => {
  it("omits bikes when the make has collector cars", () => {
    expect(renderBrand([honda("CRF450R", 5000), honda("Civic", 15000)]).rows()).toEqual(["Civic"]);
  });

  it("keeps all models when the make has no collector cars", () => {
    expect(renderBrand([honda("CRF450R", 5000), honda("CB750", 8000)]).rows().sort()).toEqual(["CB750", "CRF450R"]);
  });

  it("sorts unquoted changes last in both directions", () => {
    const page = renderBrand([honda("Beat", 20000, 1), honda("Civic", 15000), honda("S2000", 35000)]);
    act(() => page.change?.click());
    expect(page.rows()).toEqual(["S2000", "Civic", "Beat"]);
    act(() => page.change?.click());
    expect(page.rows()).toEqual(["Civic", "S2000", "Beat"]);
  });

  it("excludes prices with no sales in the past year from the median", () => {
    expect(renderBrand([honda("Civic", 15000), honda("S2000", 35000), honda("Beat", 5000, 0)]).median).toBe("$25,000");
  });

  it("uses all prices when no model sold in the past year", () => {
    expect(renderBrand([honda("Civic", 15000, 0), honda("S2000", 35000, 0)]).median).toBe("$25,000");
  });
});
