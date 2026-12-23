import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import type { MarketModel } from "@/lib/marketModel";
import WatchlistPanel from "./WatchlistPanel";

vi.mock("@/lib/auctionsQueries", () => ({ useMarketModels: () => market }));
vi.mock("@/lib/preferences", () => ({
  usePreferences: () => ({ preferences: { interestsMakes: ["BMW"], interestsEras: [] } }),
  useWatchlists: () => ({ isLoadingError: listFails }),
  toInterests: () => ({ makes: ["BMW"], eras: [] }),
}));
vi.mock("@/lib/watchlist", () => ({ useWatchlist: () => tracked }));
vi.mock("@/components/shared/WatchStar", () => ({ default: () => null }));
vi.mock("@/components/shared/Sparkline", () => ({ default: () => null }));

const models: MarketModel[] = ["M3", "M5", "M6", "911"].map(model => ({
  id: model,
  make: model === "911" ? "Porsche" : "BMW",
  model,
  yearStart: 1980,
  yearEnd: 1985,
  avgPrice: 20000,
  auctionVolume: 10,
  totalSales: 100,
  lastSaleDate: null,
  priceHistory: [10000, 11000],
  monthLabels: ["M0", "M1"],
}));

let market: { data?: MarketModel[]; isError?: boolean; isLoadingError?: boolean } = { data: models };
let tracked: string[];
let listFails = false;
const renderPanel = (ids: string[]) => {
  tracked = ids;
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(<StaticRouter location="/"><WatchlistPanel range="1M" /></StaticRouter>);
  return container;
};

it("drops stale IDs and widens suggestions when only two untracked models match", () => {
  const panel = renderPanel(["missing", "M3"]);
  expect(panel).toHaveTextContent("1 tracked");
  const lists = panel.querySelectorAll("ul");
  expect(lists[0]).toHaveTextContent("BMW M3");
  expect(lists[1]).not.toHaveTextContent("BMW M3");
  expect(lists[1]).toHaveTextContent("Porsche 911");
});

it("keeps suggestions within interests at three matches", () => {
  const panel = renderPanel(["missing"]);
  expect(panel).toHaveTextContent("Nothing tracked yet");
  expect(panel.querySelectorAll("li")).toHaveLength(3);
  expect(panel).not.toHaveTextContent("Porsche 911");
});

it("blames the market data only when none has loaded", () => {
  market = { isError: true, isLoadingError: true };
  expect(renderPanel([])).toHaveTextContent("Market data is unavailable right now.");
  market = { data: [], isError: true, isLoadingError: false };
  expect(renderPanel([])).toHaveTextContent("Star a model in the screener");
  market = { data: models };
});

it("says the watchlist is unavailable instead of empty when it fails to load", () => {
  listFails = true;
  const panel = renderPanel([]);
  listFails = false;
  expect(panel).toHaveTextContent("Your watchlist is unavailable right now.");
  expect(panel).not.toHaveTextContent("Nothing tracked yet");
  expect(panel).toHaveTextContent("BMW M3");
});
