import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { defined } from "@/test/defined";
import { model } from "@/test/marketModel";
import Garage from "./Garage";

vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/garage/CarSheet", () => ({ default: ({ open }: { open: boolean }) => (open ? <output>car form</output> : null) }));
vi.mock("@/components/charts/StockChart", () => ({ default: () => null }));
let listsFail = false;
let listsLoading = false;
let garageState: { isPending?: boolean; isError?: boolean; isLoadingError?: boolean; garage?: never[] } = {};
vi.mock("@/lib/preferences", () => ({
  DEFAULT_WATCHLIST_NAME: "Watchlist",
  usePreferences: () => ({ preferences: { defaultRange: "1Y" } }),
  useGarage: () => ({ garage: [{ id: "mine", modelSlug: "bmw/m3", purchasePrice: 42_000 }], ...garageState }),
  useWatchlists: () => (listsLoading ? { watchlists: [], isPending: true } : listsFail ? { watchlists: [], isLoadingError: true } : { watchlists: [
    { id: "default", name: "Watchlist", position: 0, modelSlugs: ["stale/id"] },
    { id: "custom", name: "Shortlist", position: 1, modelSlugs: ["honda/s2000"] },
  ] }),
  useSaveGarageCar: vi.fn(),
  useDeleteGarageCar: vi.fn(),
  useSaveWatchlist: vi.fn(),
  useDeleteWatchlist: vi.fn(),
}));
vi.mock("@/hooks/use-default-watchlist-sync", () => ({ useDefaultWatchlistSync: vi.fn() }));
vi.mock("@/lib/auctionsQueries", () => ({ useMarketModels: () => ({ data: [
  model("porsche/911", "Porsche", 81_000, 40),
  model("honda/s2000", "Honda", 35_000, 20),
  model("bmw/m3", "BMW", 52_000, 50),
] }) }));
import { commitWatchlist } from "@/lib/watchlist";

afterEach(() => {
  commitWatchlist([]);
  garageState = {};
  listsFail = false;
  listsLoading = false;
  vi.unstubAllGlobals();
});

it("prices owned cars, shared stars and custom watchlists from their own model slugs", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  commitWatchlist(["porsche/911"]);
  const container = document.createElement("div");
  const root = createRoot(container);
  const panel = () => defined(container.querySelector('[role="tabpanel"]'));
  const links = () => Array.from(panel().querySelectorAll("a"), (a) => a.getAttribute("href"));
  try {
    act(() => root.render(<MemoryRouter><Garage /></MemoryRouter>));
    expect(links()).toEqual(["/car/bmw/m3"]);
    expect(panel()).toHaveTextContent("Cost basis$42,000");
    expect(panel()).toHaveTextContent("Market value$52,000");
    act(() => defined(container.querySelector<HTMLButtonElement>("#garage-tab-watchlists")).click());
    expect(links()).toEqual(["/car/porsche/911", "/car/honda/s2000"]);
    expect(panel()).toHaveTextContent(/Watchlist.*Porsche 911.*\$81,000.*Shortlist.*Honda s2000.*\$35,000/);
    expect(panel()).not.toHaveTextContent("stale/id");
  } finally {
    act(() => root.unmount());
  }
});

it.each(["loading", "failed"])("shows no count beside a watchlist that is %s", (state) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  commitWatchlist(["porsche/911"]);
  listsLoading = state === "loading";
  listsFail = state === "failed";
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    act(() => root.render(<MemoryRouter><Garage /></MemoryRouter>));
    act(() => defined(container.querySelector<HTMLButtonElement>("#garage-tab-watchlists")).click());
    expect(defined(container.querySelector("h2")).textContent?.trim()).toBe("Watchlist");
    listsLoading = false;
    listsFail = false;
    act(() => root.render(<MemoryRouter><Garage key="loaded" /></MemoryRouter>));
    act(() => defined(container.querySelector<HTMLButtonElement>("#garage-tab-watchlists")).click());
    expect(defined(container.querySelector("h2"))).toHaveTextContent("Watchlist 1");
  } finally {
    act(() => root.unmount());
  }
});

it.each([
  ["failed", { isError: true, isLoadingError: true }, "Your garage is unavailable right now."],
  ["loading", { isPending: true }, "Loading your garage…"],
])("says the garage read %s instead of showing it empty, and still lets a car be added", (_state, state, message) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  garageState = { garage: [], ...state };
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    act(() => root.render(<MemoryRouter><Garage /></MemoryRouter>));
    const panel = defined(container.querySelector('[role="tabpanel"]'));
    expect(panel.textContent).toBe(`${message}Add a car`);
    expect(container).not.toHaveTextContent("car form");
    act(() => defined(panel.querySelector("button")).click());
    expect(container).toHaveTextContent("car form");
  } finally {
    act(() => root.unmount());
  }
});

it("keeps the loaded cars on screen when a background refresh fails", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  garageState = { isError: true, isLoadingError: false };
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    act(() => root.render(<MemoryRouter><Garage /></MemoryRouter>));
    expect(defined(container.querySelector('[role="tabpanel"]'))).toHaveTextContent("Market value$52,000");
  } finally {
    act(() => root.unmount());
  }
});

it("says the watchlists are unavailable instead of empty when they fail to load", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  listsFail = true;
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    act(() => root.render(<MemoryRouter><Garage /></MemoryRouter>));
    act(() => defined(container.querySelector<HTMLButtonElement>("#garage-tab-watchlists")).click());
    expect(container).toHaveTextContent("Your watchlists are unavailable right now.");
    expect(container).not.toHaveTextContent("Nothing here yet");
  } finally {
    act(() => root.unmount());
  }
});
