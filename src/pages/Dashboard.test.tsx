import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PANEL_IDS } from "@/lib/dashboardLayout";
import type { RangeKey } from "@/lib/marketMetrics";
import { MemoryRouter } from "react-router-dom";
import { DEFAULT_GRIDS, isTiling, type GridLayout } from "@/lib/dashboardGrid";
import type { Preferences, PreferencesEdit } from "@/lib/preferences";
import { defined } from "@/test/defined";
import Dashboard from "./Dashboard";

const mutate = vi.fn<(patch: Partial<Preferences>) => void>();
const saved = {
  lg: DEFAULT_GRIDS.xl.map(item => item.i === "screener" ? { ...item, h: item.h + 1 } : item),
  xl: DEFAULT_GRIDS.lg,
};
const gridLayout = vi.fn<(layout: GridLayout) => void>();
let preference: RangeKey;
let allPanels = false;
let unavailable = false;
vi.mock("@/lib/preferences", async (importOriginal) => {
  const { DEFAULT_PREFERENCES, listChange } = await importOriginal<typeof import("@/lib/preferences")>();
  const preferences = () => ({
    ...DEFAULT_PREFERENCES,
    defaultRange: preference,
    layout: allPanels ? { order: [], hidden: [], grid: saved } : { order: [], hidden: PANEL_IDS.filter((id) => id !== "index") },
  });
  return {
    DEFAULT_PREFERENCES,
    listChange,
    toInterests: () => ({ makes: [], eras: [] }),
    usePreferences: () => ({ unavailable, preferences: preferences() }),
    useUpdatePreferences: () => ({
      mutate: (edit: PreferencesEdit) => mutate(typeof edit === "function" ? edit(preferences()) : edit),
    }),
  };
});
vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/layout/AppFooter", () => ({ default: () => null }));
vi.mock("@/components/dashboard/CustomizeSheet", () => ({
  default: ({ onToggle }: { onToggle: (id: string) => void }) =>
    allPanels ? <button onClick={() => onToggle("movers")}>Toggle movers</button> : null,
}));
vi.mock("@/components/dashboard/DashboardGrid", () => ({
  default: ({ layout, editing, onChange }: { layout: GridLayout; editing: boolean; onChange: (next: GridLayout) => void }) => {
    gridLayout(layout);
    return <button disabled={!editing} onClick={() => onChange(DEFAULT_GRIDS.xl)}>Save</button>;
  },
}));
vi.mock("@/components/dashboard/MarketMovers", () => ({ default: ({ range }: { range: RangeKey }) => <output>movers {range}</output> }));
vi.mock("@/components/dashboard/MarketIndexes", () => ({ default: ({ range }: { range: RangeKey }) => <output>indexes {range}</output> }));
vi.mock("@/components/dashboard/DashboardHeatMap", () => ({ default: ({ range }: { range: RangeKey }) => <output>heatmap {range}</output> }));
vi.mock("@/components/dashboard/WatchlistPanel", () => ({ default: ({ range }: { range: RangeKey }) => <output>watchlist {range}</output> }));
vi.mock("@/components/shared/WatchStar", () => ({ default: () => null }));
vi.mock("@/components/shared/Sparkline", () => ({
  default: ({ data }: { data: number[] }) => <span data-trend>{data.join(",")}</span>,
}));
vi.mock("@/lib/auctionsQueries", () => ({
  useMarketModels: () => ({ data: [{
    id: "honda/civic", make: "Honda", model: "Civic", yearStart: 2000, yearEnd: 2001,
    priceHistory: [10000, 40000, 40000, 40000, 40000, 40000, 40000, 20000],
    avgPrice: 20000, auctionVolume: 30, totalSales: 50,
  }] }),
}));
vi.mock("@/components/dashboard/HeadlineIndex", () => ({
  default: ({ range, onRangeChange }: { range: RangeKey; onRangeChange: (next: RangeKey) => void }) => (
    <button onClick={() => onRangeChange("5Y")}>{range}</button>
  ),
}));

const key = "borsa.dashboard.range";
afterEach(() => {
  vi.unstubAllGlobals();
  gridLayout.mockClear();
  allPanels = false;
  unavailable = false;
  mutate.mockClear();
});

it.each([
  ["1Y", "6M", "6M"],
  ["5Y", "6M", "5Y"],
  ["3Y", "6M", "6M"],
  ["1Y", "3Y", "1Y"],
] as const)("resolves preference %s and legacy %s to %s, then writes both stores", (preferred, legacy, expected) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  preference = preferred;
  const setItem = vi.fn();
  vi.stubGlobal("localStorage", { getItem: (name: string) => name === key ? JSON.stringify(legacy) : null, setItem });
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(<TooltipProvider><Dashboard /></TooltipProvider>));
  try {
    const button = container.querySelector("button");
    expect(button).toHaveTextContent(expected);
    mutate.mockClear();
    act(() => button?.click());
    expect(mutate).toHaveBeenCalledWith({ defaultRange: "5Y" });
    expect(setItem).toHaveBeenCalledWith(key, JSON.stringify("5Y"));
  } finally {
    act(() => root.unmount());
  }
});

function renderDashboard() {
  allPanels = true;
  preference = "6M";
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: vi.fn() });
  const container = document.createElement("div");
  const root = createRoot(container);
  const render = () => act(() => root.render(<MemoryRouter><TooltipProvider><Dashboard /></TooltipProvider></MemoryRouter>));
  render();
  const button = (label: string) => Array.from(container.querySelectorAll("button")).find(b => b.textContent === label);
  return { container, render, button, unmount: () => act(() => root.unmount()) };
}

it("shares the headline window with every panel including the screener change and trend", () => {
  const { container, button, render, unmount } = renderDashboard();
  const panels = () => Array.from(container.querySelectorAll("output"), node => node.textContent);
  try {
    expect(panels()).toEqual(["watchlist 6M", "indexes 6M", "movers 6M", "heatmap 6M"]);
    expect(container.querySelector("tbody")).toHaveTextContent("−50.0%");
    expect(container.querySelector("[data-trend]")?.textContent).toBe("0,0,0,0,0,0,-50");
    act(() => defined(button("6M")).click());
    expect(mutate).toHaveBeenCalledWith({ defaultRange: "5Y" });
    preference = defined(mutate.mock.lastCall?.[0].defaultRange);
    render();
    expect(panels()).toEqual(["watchlist 5Y", "indexes 5Y", "movers 5Y", "heatmap 5Y"]);
    expect(container.querySelector("tbody")).toHaveTextContent("+100.0%");
    expect(container.querySelector("[data-trend]")?.textContent).toBe("0,300,300,300,300,300,300,100");
  } finally {
    unmount();
  }
});

it("pauses arranging in flow, restores it on widening and saves only the active grid", () => {
  let width = 1024;
  const media = new EventTarget();
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: width >= Number(query.match(/\d+/)?.[0]),
    addEventListener: media.addEventListener.bind(media),
    removeEventListener: media.removeEventListener.bind(media),
  }));
  const resize = (next: number) => {
    width = next;
    act(() => { media.dispatchEvent(new Event("change")); });
  };
  const { button, unmount } = renderDashboard();
  try {
    expect(button("Save")).toBeDisabled();
    const initial = gridLayout.mock.lastCall?.[0];
    const originalLg = structuredClone(saved.lg);
    expect(initial).toEqual(originalLg);
    act(() => defined(button("Arrange")).click());
    expect(button("Save")).toBeEnabled();
    expect(gridLayout.mock.lastCall?.[0]).toBe(initial);
    resize(1023);
    expect(button("Arrange")).toBeUndefined();
    expect(button("Done")).toBeUndefined();
    expect(button("Save")).toBeUndefined();
    resize(1920);
    expect(gridLayout.mock.lastCall?.[0]).toEqual(saved.xl);
    expect(button("Save")).toBeEnabled();
    act(() => defined(button("Save")).click());
    expect(mutate).toHaveBeenCalledWith({ layout: { order: [], hidden: [], grid: { lg: originalLg, xl: DEFAULT_GRIDS.xl } } });
    act(() => defined(button("Done")).click());
    act(() => defined(button("Toggle movers")).click());
    const grids = defined(mutate.mock.lastCall?.[0].layout?.grid);
    for (const grid of [defined(grids.lg), defined(grids.xl)]) {
      expect(isTiling(grid)).toBe(true);
      expect(grid.map(({ i }) => i).sort()).toEqual(PANEL_IDS.filter(id => id !== "movers").sort());
    }
  } finally {
    unmount();
  }
});

it("says the saved settings are unavailable while keeping the market panels", () => {
  unavailable = true;
  const { container, unmount } = renderDashboard();
  try {
    expect(container.querySelector('[role="status"]')).toHaveTextContent("Your settings are unavailable right now.");
    expect(container.querySelectorAll("output")).toHaveLength(4);
  } finally {
    unmount();
  }
});
