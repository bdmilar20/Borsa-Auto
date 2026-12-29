import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MarketModel } from "@/lib/marketModel";
import { defined } from "@/test/defined";
import type { ChartSeries } from "@/components/charts/types";
import BrandPage from "./BrandPage";

let models: MarketModel[];
let topSales: { data?: object[]; isError?: boolean; isLoadingError?: boolean } = {};
vi.mock("@/lib/auctionsQueries", () => ({
  useMarketModels: () => ({ data: models }),
  useTopSales: () => topSales,
  useModelPhotos: () => ({}),
}));
vi.mock("@/lib/preferences", () => ({
  usePreferences: () => ({ preferences: {} }),
  toInterests: () => ({ makes: [], eras: ["1990s"] }),
}));
vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/charts/StockChart", () => ({
  default: ({ mode, series, range, onRangeChange }: {
    mode: string; series: ChartSeries[]; range: string; onRangeChange: (key: string) => void;
  }) => (
    <button data-mode={mode} data-range={range} onClick={() => onRangeChange("3M")}>
      {series.map(line => line.name).join(",")}
    </button>
  ),
}));
vi.mock("@/components/shared/Sparkline", () => ({
  default: ({ data }: { data: number[] }) => <output>{data.join(",")}</output>,
}));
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
  topSales = {};
  vi.unstubAllGlobals();
});

function renderBrand(data: MarketModel[], path = "/brand/honda") {
  models = data;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  root = createRoot(container);
  act(() => root.render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/brand/:make" element={<BrandPage />} /></Routes>
    </MemoryRouter>,
  ));
  return {
    container,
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

it("uses the data spelling and ranks by relevance including the preferred era", () => {
  const page = renderBrand([
    honda("Civic", 21000),
    { ...honda("Prelude", 20000), yearStart: 1992, yearEnd: 1996 },
    honda("Beat", 10000),
  ]);
  expect(page.container.querySelector("h1")).toHaveTextContent("Honda");
  expect(page.rows()).toEqual(["Prelude", "Civic", "Beat"]);
});

it("charts the six most traded models in percent by default and offers dollars", () => {
  const { container, rows } = renderBrand(Array.from({ length: 41 }, (_, i) => honda(`Civic ${i}`, 20000, i)));
  const chart = defined(container.querySelector("[data-mode]"));
  expect(chart.textContent).toBe("Civic 40,Civic 39,Civic 38,Civic 37,Civic 36,Civic 35");
  expect(chart).toHaveAttribute("data-mode", "percent");
  act(() => defined(container.querySelector<HTMLButtonElement>('[aria-label="Show prices"]')).click());
  expect(chart).toHaveAttribute("data-mode", "price");
  expect(rows()).toHaveLength(40);
  act(() => defined(Array.from(container.querySelectorAll("button")).find(b => b.textContent === "Show all 41 models")).click());
  expect(rows()).toHaveLength(41);
});

it("re-ranks quoted changes and rebases row trends when the chart window changes", () => {
  const series = (model: string, first: number, second: number) => ({
    ...honda(model, 20000),
    priceHistory: [first, second, second, second, 20000],
    monthLabels: ["Jan", "Feb", "Mar", "Apr", "May"].map(month => month + " 2025"),
    sampleSizes: [10, 10, 10, 10, 10],
  });
  const page = renderBrand([series("Civic", 10000, 40000), series("Beat", 40000, 10000)]);
  act(() => defined(page.change).click());
  expect(page.rows()).toEqual(["Civic", "Beat"]);
  expect(page.container.querySelector("tbody output")?.textContent).toBe("0,300,300,300,100");
  const chart = defined(page.container.querySelector<HTMLButtonElement>("[data-range]"));
  expect(chart).toHaveAttribute("data-range", "5Y");
  act(() => chart.click());
  expect(chart).toHaveAttribute("data-range", "3M");
  expect(page.rows()).toEqual(["Beat", "Civic"]);
  expect(page.container.querySelector("tbody output")?.textContent).toBe("0,0,0,100");
});

it("says a make with a percent sign was not found instead of crashing", () => {
  renderBrand([honda("Civic", 20_000)], "/brand/100%25");
  expect(document.title).toContain("Brand not found");
});

it("shows top sales as unavailable only when none are loaded", () => {
  topSales = { isError: true, isLoadingError: true };
  expect(renderBrand([honda("Civic", 20_000)]).container).toHaveTextContent("Top sales are unavailable right now.");
  act(() => root.unmount());
  topSales = {
    data: [{ id: 1, title: "Honda Civic Type R", soldPrice: 45_000, soldDate: "2026-01-01", url: null }],
    isError: true,
    isLoadingError: false,
  };
  const { container } = renderBrand([honda("Civic", 20_000)]);
  expect(container).toHaveTextContent("$45,000");
  expect(container).not.toHaveTextContent("Top sales are unavailable right now.");
});
