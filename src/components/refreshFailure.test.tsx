import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import PriceModelPanel from "@/components/car/PriceModelPanel";
import DashboardHeatMap from "@/components/dashboard/DashboardHeatMap";
import HeadlineIndex from "@/components/dashboard/HeadlineIndex";
import MarketIndexes from "@/components/dashboard/MarketIndexes";
import MarketMovers from "@/components/dashboard/MarketMovers";
import MarketSnapshot from "@/components/dashboard/MarketSnapshot";
import ScreenerTable from "@/components/dashboard/ScreenerTable";
import { TooltipProvider } from "@/components/ui/tooltip";
import { sleep } from "@/lib/timers";
import { supabaseFake } from "@/test/supabaseFake";
import { waitFor } from "@/test/renderHook";
import Research from "@/pages/Research";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/lib/useAuth", () => ({ useAuth: () => ({ session: null }) }));
vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: React.PropsWithChildren) => children }));
vi.mock("@/components/charts/StockChart", () => ({ default: () => <output>chart</output> }));

const months = ["2026-09-01", "2026-10-01", "2026-11-01"];
const indexRows = months.map((month_start, i) => ({
  segment: "Blue Chip", month_start, level: 100 + i, constituents: 20, window_sales: 90, max_weight_share: 0.1, published: true, provisional: false,
}));
const tables: Record<string, object[]> = {
  model_price_stats: [1, 2].map((n) => ({
    slug: `bmw/m${n}`, make: "BMW", model: `M${n}`, year_min: 1988, year_max: 1995, sales_total: 300, sales_12m: 100,
    last_sale_date: "2026-11-20", first_month: "2026-09-01", monthly_median: [40_000, 45_000, 50_000 * n], monthly_count: [30, 30, 30], parent_slug: null,
  })),
  collector_car_index: indexRows,
  collector_index_segments: indexRows,
  auctions: [{ id: 1, title: "1988 Porsche 959", make: "Porsche", model: "959", year: 1988, outcome: "sold", sold_price_usd: 2_000_000, sold_date: "2026-05-01" }],
  price_model_terms: [{ term: "manual", coef: 0.1, se: 0.01, n: 5000 }],
  model_price_drivers: [{ slug: "bmw/m3", n_sales: 80, n_miles: 70, ref_miles: 50_000, mileage_raw: -0.2, mileage_elasticity: -0.2, share_manual: 0.5, share_one_owner: 0.2, share_long_owned: 0.2, share_no_reserve: 0.3, share_foreign_spec: 0.1, mean_year: 1992 }],
  research_stats: ["month", "ttm"].map((period) => ({
    period, period_start: "2026-11-01", period_end: "2026-11-01", kind: "make", key: "Porsche", sold: 200, bid_to: 20, median_price: 80_000, sold_usd: 16_000_000, models: 12,
  })),
};

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  supabaseFake.reset();
  vi.unstubAllGlobals();
});

const cases: [string, ReactElement, string][] = [
  ["heat map", <DashboardHeatMap range="1M" />, "MARKET HEAT MAP"],
  ["movers", <MarketMovers range="1M" />, "BMW M2"],
  ["indexes", <MarketIndexes range="1M" />, "Blue Chip"],
  ["headline index", <HeadlineIndex range="1M" />, "chart"],
  ["snapshot", <MarketSnapshot />, "$2,000,000"],
  ["screener", <ScreenerTable range="1M" onRangeChange={() => {}} />, "BMW M2"],
  ["price model", <PriceModelPanel slug="bmw/m3" median={50_000} yearMin={1988} yearMax={1995} />, "Mileage"],
  ["research briefs", <Research />, "Porsche"],
];

it.each(cases)("%s keeps its data when a background refresh fails", async (name, element, shown) => {
  supabaseFake.respond((call) => ({ data: tables[call.table] ?? [], count: 100 }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  act(() => root.render(
    <QueryClientProvider client={client}>
      <MemoryRouter><TooltipProvider>{element}</TooltipProvider></MemoryRouter>
    </QueryClientProvider>,
  ));
  await waitFor(() => expect(container).toHaveTextContent(shown));
  await waitFor(() => expect(client.isFetching()).toBe(0));
  await act(() => sleep(20));
  const shownWithoutPins = () => {
    const copy = container.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('[aria-label^="Pin "]').forEach((pin) => pin.remove());
    return copy.innerHTML;
  };
  const before = shownWithoutPins();
  const pins = () => container.querySelectorAll('[aria-label^="Pin "]').length;
  expect(pins()).toBe(name === "indexes" ? 1 : 0);
  expect(before).not.toMatch(/unavailable|could not be loaded/);

  for (const query of client.getQueryCache().getAll()) {
    query.setState({ status: "error", error: new Error("timeout"), fetchStatus: "idle" });
  }
  await act(() => sleep(20));
  expect(shownWithoutPins()).toBe(before);
  expect(pins()).toBe(0);
});
