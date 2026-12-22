import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defined } from "@/test/defined";
import type { MarketModel } from "@/lib/marketModel";
import { PAGE_SIZE } from "./screener/screenerModel";
import ScreenerTable from "./ScreenerTable";

vi.mock("@/lib/auctionsQueries", () => ({ useMarketModels: () => ({ data: models }) }));
vi.mock("@/lib/preferences", () => ({ usePreferences: () => ({}), toInterests: () => undefined }));
vi.mock("./CompareTray", () => ({ default: () => null, MAX_COMPARE: 4 }));
vi.mock("@/components/shared/WatchStar", () => ({ default: () => null }));
vi.mock("@/components/shared/Sparkline", () => ({
  default: ({ data, domain }: { data: number[]; domain?: number[] }) => (
    <span data-trend={data.join(",")} data-domain={domain?.join(",")} />
  ),
}));

const models: MarketModel[] = Array.from({ length: PAGE_SIZE + 1 }, (_, i) => ({
  id: `bmw/${i}`,
  make: "BMW",
  model: i === PAGE_SIZE ? "Outlier" : `Regular ${i}`,
  yearStart: 1980,
  yearEnd: 1985,
  avgPrice: 20000,
  auctionVolume: 100 - i,
  totalSales: 100,
  lastSaleDate: null,
  priceHistory: i === PAGE_SIZE ? [10000, 18000] : i === 0 ? [20000, 19000] : [10000, 11000],
  monthLabels: ["M0", "M1"],
}));

let container: HTMLDivElement;
beforeEach(() => {
  container = document.createElement("div");
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

const mount = () => {
  const root = createRoot(container);
  act(() => root.render(
    <MemoryRouter>
      <ScreenerTable range="1M" onRangeChange={vi.fn()} />
    </MemoryRouter>,
  ));
  return () => act(() => root.unmount());
};

afterEach(() => {
  container.remove();
  vi.unstubAllGlobals();
});

const filter = () => defined(container.querySelector<HTMLInputElement>('[aria-label="Filter models by name"]'));
const search = (value: string) => act(() => {
  const input = filter();
  defined(Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set).call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
});

it("keeps keyboard focus on the sort button when the table reorders", () => {
  document.body.append(container);
  const unmount = mount();
  const button = defined(container.querySelector<HTMLButtonElement>('[title="Sort by Make + Model"]'));
  button.focus();
  act(() => button.click());
  expect(button).toHaveFocus();
  expect(button.closest("th")).toHaveAttribute("aria-sort", "ascending");
  unmount();
});

it("starts with an empty text filter on the next visit", () => {
  const leave = mount();
  const sort = () => defined(container.querySelector<HTMLButtonElement>('[title="Sort by Make + Model"]'));
  search("Outlier");
  expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
  act(() => sort().click());
  leave();
  const unmount = mount();
  expect(sort().closest("th")).toHaveAttribute("aria-sort", "ascending");
  expect(filter().value).toBe("");
  expect(container.querySelectorAll("tbody tr")).toHaveLength(PAGE_SIZE);
  unmount();
});

it("shares percentage bounds across only the rows displayed after pagination and filtering", () => {
  const unmount = mount();
  const domains = () => Array.from(container.querySelectorAll("[data-trend]"), el => el.getAttribute("data-domain"));
  expect(domains()).toEqual(Array(PAGE_SIZE).fill("-5,10"));
  expect(container.querySelectorAll('[data-trend="0,-5"]')).toHaveLength(1);
  expect(container.querySelectorAll('[data-trend="0,10"]')).toHaveLength(PAGE_SIZE - 1);
  const more = defined(Array.from(container.querySelectorAll("button")).find(b => b.textContent?.startsWith("Show ")));
  act(() => more.click());
  expect(domains()).toEqual(Array(PAGE_SIZE + 1).fill("-5,80"));
  expect(container.querySelectorAll('[data-trend="0,80"]')).toHaveLength(1);
  search("Regular");
  expect(domains()).toEqual(Array(PAGE_SIZE).fill("-5,10"));
  unmount();
});
