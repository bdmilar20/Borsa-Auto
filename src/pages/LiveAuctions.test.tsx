import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import { defined } from "@/test/defined";
import LiveAuctions from "./LiveAuctions";

const url = "https://bringatrailer.com/listing/honda-civic/";
const auction = { id: 1, title: "Honda Civic", currentBid: 10000, currency: "USD", url, endsAt: 3600000 };
let feed: { data?: { auctions: readonly (typeof auction)[] }; isError?: boolean; isLoading?: boolean };
let resultsState: { data?: typeof results; isError?: boolean; isLoading?: boolean; isLoadingError?: boolean };
const results = [
  { id: 1, make: "Honda", model: "Civic", sold_price_usd: 15000, sold_price: 15000, currency: "USD" },
  { id: 2, make: "Honda", model: "Beat", sold_price_usd: 5000, sold_price: 5000, currency: "USD" },
  { id: 3, make: "Honda", model: "Prelude", sold_price_usd: null, sold_price: 12000, currency: "EUR" },
  { id: 4, make: "Honda", model: "S2000", sold_price_usd: 0, sold_price: 0, currency: "USD" },
];

vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/hooks/use-now", () => ({ useNow: () => 0 }));
vi.mock("@/lib/auctionsQueries", () => ({
  useLiveAuctions: () => feed,
  useAuctionResults: () => resultsState,
}));

let container: HTMLDivElement;
let render: () => void;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  const root = createRoot(container);
  feed = { data: { auctions: [auction] } };
  resultsState = { data: results };
  render = () => act(() => root.render(<LiveAuctions />));
  return () => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  };
});

function switchTab(label: string) {
  act(() => defined(Array.from(container.querySelectorAll("button")).find(b => b.textContent === label)).click());
}

it("links the title, bid and countdown directly to BaT without embedding listing photos on either tab", () => {
  render();
  for (const tab of ["LIVE", "ENDING SOON"]) {
    switchTab(tab);
    const link = container.querySelector("a");
    expect(link).toHaveAttribute("href", url);
    expect(link).toHaveTextContent("Honda Civic");
    expect(link).toHaveTextContent("$10,000");
    expect(link).toHaveTextContent("1h");
    expect(container.querySelector("img")).toBeNull();
  }
});

it.each([
  [{ isLoading: true }, "Loading auctions running now"],
  [{ isError: true }, "Live auctions are unavailable"],
  [{ data: { auctions: [] } }, "No auctions are running"],
] as const)("shares feed state %j between tabs", (state, message) => {
  feed = { ...state };
  render();
  expect(container).toHaveTextContent(message);
  switchTab("ENDING SOON");
  expect(container).toHaveTextContent(message);
});

it.each([{ isLoading: true }, { isError: true }])("claims no auction counts while the feed is %j", (state) => {
  feed = { ...state };
  render();
  expect(container).not.toHaveTextContent(/0 (Live Now|Ending Today)/);
});

it("does not say nothing is running when auctions only end later", () => {
  feed = { data: { auctions: [{ ...auction, endsAt: 48 * 3600000 }] } };
  render();
  expect(container).toHaveTextContent("1 Live Now");
  switchTab("ENDING SOON");
  expect(container).toHaveTextContent("No auctions end in the next 24 hours.");
  expect(container).not.toHaveTextContent("No auctions are running");
});

it("says the feed is unavailable when a refresh fails with nothing cached ending soon", () => {
  feed = { data: { auctions: [{ ...auction, endsAt: 48 * 3600000 }] }, isError: true };
  render();
  switchTab("ENDING SOON");
  expect(container).toHaveTextContent("Live auctions are unavailable right now.");
  expect(container).not.toHaveTextContent("No auctions end in the next 24 hours.");
});

it("claims no sold count while results load", () => {
  resultsState = { isLoading: true };
  render();
  switchTab("RESULTS");
  expect(container).toHaveTextContent("Loading results");
  expect(container).not.toHaveTextContent("0 sold");
});

it("says results are unavailable instead of claiming there are none", () => {
  resultsState = { isError: true, isLoadingError: true };
  render();
  switchTab("RESULTS");
  expect(container).toHaveTextContent("Results are unavailable right now.");
  expect(container).not.toHaveTextContent("No results found");
  expect(container).not.toHaveTextContent("0 sold");
});

it("keeps loaded results on screen when a background refresh fails", () => {
  resultsState = { data: results, isError: true, isLoadingError: false };
  render();
  switchTab("RESULTS");
  expect(container.querySelectorAll("tbody tr")).toHaveLength(4);
  expect(container).toHaveTextContent("Avg sale: $10,000");
});

it("averages only positive USD prices and opens result details from a native button", () => {
  render();
  switchTab("RESULTS");
  expect(container).toHaveTextContent("Avg sale: $10,000");
  expect(container.querySelectorAll("tbody tr")).toHaveLength(4);
  const button = defined(container.querySelector<HTMLButtonElement>("tbody button"));
  expect(button).toHaveTextContent("Honda Civic");
  act(() => button.click());
  expect(document.querySelector('[role="dialog"]')).toHaveTextContent("Honda Civic");
});

it("also opens the matching result from a click outside the title button", () => {
  render();
  switchTab("RESULTS");
  act(() => defined(container.querySelector<HTMLTableCellElement>("tbody tr:nth-child(2) td:nth-child(2)")).click());
  expect(document.querySelector('[role="dialog"]')).toHaveTextContent("Honda Beat");
});
