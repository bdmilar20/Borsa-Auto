import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import SimilarCars from "@/components/car/SimilarCars";
import ValueBandCard from "@/components/car/ValueBandCard";
import VariantIndex from "@/components/car/VariantIndex";
import VariantTable from "@/components/car/VariantTable";
import CompareTray from "@/components/dashboard/CompareTray";
import MarketSnapshot from "@/components/dashboard/MarketSnapshot";
import ScreenerTable from "@/components/dashboard/ScreenerTable";
import WatchlistPanel from "@/components/dashboard/WatchlistPanel";
import OwnedCars from "@/components/garage/OwnedCars";
import { EMPTY_ANSWERS } from "@/components/onboarding/answers";
import PreferencesForm from "@/components/onboarding/PreferencesForm";
import ReadyScreen from "@/components/onboarding/ReadyScreen";
import ModelPhoto from "@/components/car/ModelPhoto";
import { MoversSection, PriceDistribution, TopSalesTable } from "@/components/research/BriefSections";
import { TooltipProvider } from "@/components/ui/tooltip";
import { familyOf } from "@/lib/marketModel";
import { setWatched } from "@/lib/watchlist";
import Garage from "@/pages/Garage";
import Research from "@/pages/Research";
import { stubDevice } from "@/test/accounts";
import { defined } from "@/test/defined";
import { model } from "@/test/marketModel";
import { waitFor } from "@/test/renderHook";
import { supabaseFake, type Reply } from "@/test/supabaseFake";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/lib/useAuth", () => ({ useAuth: () => ({ session: { user: { id: "u1" } } }) }));
vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: React.PropsWithChildren) => children }));
vi.mock("@/components/charts/StockChart", () => ({ default: () => null }));

const noop = () => {};
const failed: Reply = { error: { code: "57014" } };
const waiting = new Promise<Reply>(noop);
const stats = {
  slug: "bmw/m3", make: "BMW", model: "M3", year_min: 1988, year_max: 1995, sales_total: 300, sales_12m: 100,
  last_sale_date: "2026-11-20", first_month: "2026-10-01", monthly_median: [40_000, 45_000], monthly_count: [30, 30], parent_slug: null,
};
const owned = { id: "mine", model_slug: "bmw/m3", year: 1990, purchase_price: 1, purchase_date: null, notes: null };
const list = { id: "wl", name: "Shortlist", model_slugs: ["bmw/m3"], position: 1 };

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: noop, removeItem: noop });
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  supabaseFake.reset();
  vi.unstubAllGlobals();
});

function show(element: ReactElement, replies: Record<string, Reply | Promise<Reply>> = {}) {
  supabaseFake.respond((call) => replies[call.table] ?? { data: [] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() => root.render(
    <QueryClientProvider client={client}>
      <MemoryRouter><TooltipProvider>{element}</TooltipProvider></MemoryRouter>
    </QueryClientProvider>,
  ));
}
const says = (text: string | RegExp) => waitFor(() => expect(container).toHaveTextContent(text));
const openWatchlists = () => act(() => defined(container.querySelector<HTMLButtonElement>("#garage-tab-watchlists")).click());

it("screener gives no model count when the models fail to load", async () => {
  show(<ScreenerTable range="1M" onRangeChange={noop} />, { model_price_stats: failed });
  await says(/unavailable/);
  expect(container).not.toHaveTextContent("0 models");
});

it("snapshot stops loading when the models fail or the counts are missing", async () => {
  show(<MarketSnapshot />, { model_price_stats: failed });
  await says(/Sold · 12 mon\/a.*Models trackedn\/a/);
  expect(container.querySelector('[aria-label="Loading"]')).toBeNull();
});

it("garage does not invite a first car while the garage is loading", async () => {
  show(<Garage />, { user_garage: waiting, model_price_stats: { data: [stats] } });
  await says("Loading your garage");
  expect(container).not.toHaveTextContent("Add the first car you own");
});

it("garage and watchlists blame the market data, not the model, when models fail", async () => {
  show(<Garage />, { user_garage: { data: [owned] }, user_watchlists: { data: [list] }, model_price_stats: failed });
  await says("Market data is unavailable right now");
  expect(container).not.toHaveTextContent(/No market data for this model|Needs two months/);
  openWatchlists();
  await says(/Shortlist.*Market data is unavailable right now/);
  expect(container).not.toHaveTextContent("No market data for this model");
});

it("watchlists are not called empty while they load", async () => {
  const replies = { user_watchlists: waiting, model_price_stats: { data: [stats] } };
  show(<Garage />, replies);
  openWatchlists();
  await says("Loading your watchlists");
  expect(container).not.toHaveTextContent("Nothing here yet");
  show(<WatchlistPanel range="1M" />, replies);
  await says("BMW M3");
  expect(container).not.toHaveTextContent("Nothing tracked yet");
});

it("portfolio total says how many cars it covers", () => {
  const car = (id: string) => ({ id, modelSlug: id, year: null, purchasePrice: null, purchaseDate: null, notes: null });
  show(
    <OwnedCars garage={[car("bmw/m3"), car("bmw/unknown")]} models={[model("bmw/m3", "BMW", 50_000, 10)]} loading={false}
      unavailable={false} defaultRange="1Y" onAdd={noop} onEdit={noop} onRemove={noop} />,
  );
  expect(container).toHaveTextContent("1 of 2 cars have market data");
});

it("counts purchase prices without market data", () => {
  const car = { id: "mine", modelSlug: "bmw/m3", year: null, purchasePrice: 55_000, purchaseDate: null, notes: null };
  const props = { models: [], loading: false, unavailable: true, defaultRange: "1Y" as const, onAdd: noop, onEdit: noop, onRemove: noop };
  act(() => root.render(<MemoryRouter><OwnedCars garage={[car]} {...props} /></MemoryRouter>));
  expect(container).toHaveTextContent("$55,000");
  expect(container).not.toHaveTextContent("cars have a price");
  act(() => root.render(<MemoryRouter><OwnedCars garage={[car, { ...car, id: "two", purchasePrice: null }]} {...props} /></MemoryRouter>));
  expect(container).toHaveTextContent("1 of 2 cars have a price");
});

it("a photo that failed to load is not reported as missing a licence", async () => {
  show(<ModelPhoto slug="bmw/m3" make="BMW" />, { model_photos: failed });
  await says("Photo unavailable right now");
});

it("onboarding says when makes and suggestions could not load", async () => {
  show(<PreferencesForm />, { model_price_stats: failed });
  await says("Makes are unavailable right now.");
  show(<ReadyScreen starter={[]} selected={[]} onToggle={noop} answers={EMPTY_ANSWERS} models={[]} loading={false} unavailable />);
  expect(container).toHaveTextContent("Market data is unavailable right now.");
});

it("research says both brief lists failed", async () => {
  show(<Research />, { research_stats: failed });
  await says(/Briefs could not be loaded\..*Briefs could not be loaded\./);
});

it("value range and brief sections blame a failed read, not a lack of sales", () => {
  show(
    <>
      <ValueBandCard band={null} median={1} peak={1} loading={false} isError />
      <TopSalesTable sales={undefined} isError />
      <PriceDistribution counts={undefined} isError />
      <MoversSection gainers={[]} losers={[]} windowLabel="12 months" isError />
    </>,
  );
  for (const what of ["Recent sales are", "Top sales are", "Price distribution is", "Model prices are"]) {
    expect(container).toHaveTextContent(`${what} unavailable right now.`);
  }
});

it("comparison leaves out years it does not know", () => {
  show(
    <CompareTray selected={[model("bmw/m3", "BMW", 50_000, 10, [0, 0]), model("bmw/m5", "BMW", 60_000, 10)]} range="1Y"
      onRangeChange={noop} onRemove={noop} onClear={noop} />,
  );
  act(() => defined(Array.from(container.querySelectorAll("button")).find((b) => /^Compare/.test(b.textContent ?? ""))).click());
  expect(document.body).toHaveTextContent("1990–1995");
  expect(document.body).not.toHaveTextContent("0–0");
});

it("never prints year 0 for a model with no known years", () => {
  const cars = [
    { ...model("bmw/m3", "BMW", 50_000, 10, [0, 0]) },
    { ...model("bmw/e30-m3", "BMW", 60_000, 10, [0, 0]), parentId: "bmw/m3" },
    { ...model("bmw/e36-m3", "BMW", 40_000, 10, [0, 1999]), parentId: "bmw/m3" },
  ];
  show(
    <>
      <SimilarCars car={cars[0]} models={cars} months={12} />
      <VariantTable car={cars[0]} models={cars} range="1Y" />
      <VariantIndex family={defined(familyOf("bmw/m3", cars))} make="BMW" />
    </>,
  );
  expect(container).toHaveTextContent("1999");
  const cells = Array.from(container.querySelectorAll("td, p"), (el) => el.textContent);
  expect(cells.filter((text) => /^0(–|$)/.test(text ?? ""))).toEqual([]);
});

it("counts all purchases but compares only cars with both prices", () => {
  const car = { id: "one", modelSlug: "bmw/m3", year: null, purchasePrice: 55_000, purchaseDate: null, notes: null };
  show(
    <OwnedCars garage={[car, { ...car, id: "two", modelSlug: "other" }]} models={[model("bmw/m3", "BMW", 60_500, 10)]}
      loading={false} unavailable={false} defaultRange="1Y" onAdd={noop} onEdit={noop} onRemove={noop} />,
  );
  expect(container).toHaveTextContent("Cost basis$110,000");
  expect(container).toHaveTextContent("Change vs cost+$5,500");
  expect(container).toHaveTextContent(/Change %.*10.*%/);
  expect(container).toHaveTextContent("1 of 2 cars have both prices");
});

it("reports a failed list creation on a full device", async () => {
  const { storage } = stubDevice();
  storage.fill();
  show(<Garage />, { user_watchlists: { error: { code: "PGRST205" } }, model_price_stats: { data: [stats] } });
  openWatchlists();
  await says("Saved on this device");
  act(() => defined([...container.querySelectorAll("button")].find((b) => b.textContent === "New watchlist")).click());
  const input = defined(container.querySelector<HTMLInputElement>('[aria-label="Watchlist name"]'));
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "New");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(defined(container.querySelector('button[type="submit"]'))).toBeEnabled();
  act(() => defined(input.form).dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  await says("Your last change was not saved.");
  expect(container).not.toHaveTextContent("Saved on this device");
});

it("does not say a star is saved on a device that is full", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { storage } = stubDevice();
  storage.fill();
  show(<Garage />, { user_watchlists: { error: { code: "PGRST205" } }, model_price_stats: { data: [stats] } });
  openWatchlists();
  await says("Saved on this device");
  await act(() => setWatched("u1", "bmw/m3", true));
  expect(container).toHaveTextContent("Your last change was not saved.");
  expect(container).not.toHaveTextContent("Saved on this device");
});
