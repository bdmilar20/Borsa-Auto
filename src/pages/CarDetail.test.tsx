import { act, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Route, Routes, StaticRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { stubDevice } from "@/test/accounts";
import { defined } from "@/test/defined";
import { readStars, setWatched } from "@/lib/watchlist";
import type { AuctionSale } from "@/lib/marketModel";
import CarDetail from "./CarDetail";

vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/lib/auctionsQueries", () => ({
  useDormantModel: (id: string, enabled: boolean) => enabled && id === "honda/beat" ? {
    data: { id, make: "Honda", model: "Beat", totalSales: 3, lastSaleDate: "2018-01-02" },
  } : {},
  useMarketModels: () => ({
    data: [
      { id: "honda/nsx-r", make: "Honda", model: "NSX R", avgPrice: 100 },
      { id: "acura/nsx-t", make: "Acura", model: "NSX T", avgPrice: 200 },
    ].map((variant) => ({ ...variant, yearStart: 1992, yearEnd: 1995,
      priceHistory: [50, variant.avgPrice], monthLabels: ["Dec 2025", "Jan 2026"], parentId: "acura/nsx", lastSaleDate: "2026-01-01", auctionVolume: 1, totalSales: 1 })),
  }),
}));

it("uses the URL make for a split family even when the cheapest variant belongs to another make", () => {
  const html = renderToStaticMarkup(
    <StaticRouter location="/car/acura/nsx">
      <Routes>
        <Route path="/car/:make/:model" element={<CarDetail />} />
      </Routes>
    </StaticRouter>,
  );
  const page = new DOMParser().parseFromString(html, "text/html");
  expect(page.querySelector("h1")?.textContent).toBe("Acura NSX");
  expect(page.querySelector('a[href="/car/honda/nsx-r"]')?.textContent).toBe("NSX R");
  expect(page.querySelector('a[href="/car/acura/nsx-t"]')?.textContent).toBe("NSX T");
});

it("shows the dormant row's last sale instead of a stale price or a missing model", () => {
  const html = renderToStaticMarkup(
    <StaticRouter location="/car/honda/beat">
      <Routes><Route path="/car/:make/:model" element={<CarDetail />} /></Routes>
    </StaticRouter>,
  );
  const page = new DOMParser().parseFromString(html, "text/html");
  expect(page.querySelector("h1")?.textContent).toBe("Honda Beat");
  expect(page.body.textContent).toContain("no current median");
  expect(page.body.textContent).toContain("Jan 2, 2018");
});

vi.mock("@/lib/preferences", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/preferences")>()),
  useWatchlists: () => ({ watchlists: [] }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/components/car/ModelPhoto", () => ({ default: () => null }));
vi.mock("@/components/car/PriceModelPanel", () => ({ default: () => null }));
vi.mock("@/components/car/MileageScatter", () => ({
  default: ({ sales }: { sales: AuctionSale[] }) => <output>{sales.map(s => s.id).join(",")}</output>,
}));
vi.mock("@/components/car/ValueBandCard", () => ({
  default: ({ band, isError }: { band: { count: number } | null; isError: boolean }) =>
    <span>{isError ? "Band unavailable" : `Band sales ${band?.count}`}</span>,
}));
let historyState: { data?: undefined; isError?: boolean; isLoadingError?: boolean } = {};
vi.mock("@/lib/salesQueries", () => ({
  useModelSalesHistory: () => ({
    ...historyState,
    data: { sales: [1, 20, 365, 600, 730, 731].map(days => ({
      id: days, outcome: "sold", soldPrice: 20000, year: 1993, mileage: 10000,
      soldDate: new Date(Date.now() - days * 86400000).toISOString().slice(0, 10),
    })) },
  }),
}));
vi.mock("@/components/charts/StockChart", () => ({
  default: ({ header }: { header: (r: { value: number; change: number; date: string }) => ReactNode }) =>
    <section>{header({ value: 12345, change: -25, date: "Selected month" })}</section>,
}));

it("routes the variant breadcrumb through its parent and reads chart, watchlist and two-year sales data", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  stubDevice();
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    act(() => root.render(
      <MemoryRouter initialEntries={["/car/honda/nsx-r"]}>
        <Routes><Route path="/car/:make/:model" element={<CarDetail />} /></Routes>
      </MemoryRouter>,
    ));
    const nav = container.querySelector('nav[aria-label="Breadcrumb"]');
    expect(nav?.querySelector('a[href="/brand/Honda"]')).toHaveTextContent("Honda");
    expect(nav?.querySelector('a[href="/car/acura/nsx"]')).toHaveTextContent("NSX");
    expect(nav?.querySelector('[aria-current="page"]')).toHaveTextContent("NSX R");
    expect(container).toHaveTextContent("$12,345");
    expect(container).toHaveTextContent("−25.0%");
    expect(container).toHaveTextContent("Selected month");
    const track = defined(Array.from(container.querySelectorAll("button")).find(b => b.textContent === "Track this model"));
    await act(async () => track.click());
    expect(readStars(null)).toEqual({ "honda/nsx-r": true });
    expect(track).toHaveAttribute("aria-pressed", "true");
    act(() => defined(Array.from(container.querySelectorAll("button")).find(b => b.textContent === "PRICE DRIVERS")).click());
    expect(container.querySelector("output")?.textContent).toBe("1,20,365,600,730");
    expect(container).toHaveTextContent("Band sales 5");
  } finally {
    act(() => root.unmount());
    await setWatched(null, "honda/nsx-r", false);
    vi.unstubAllGlobals();
  }
});

it.each(["COMPARABLE SALES", "PRICE DRIVERS"])("keeps loaded sales in %s when a background refresh fails", (tab) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  historyState = { isError: true, isLoadingError: false };
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    act(() => root.render(
      <MemoryRouter initialEntries={["/car/honda/nsx-r"]}>
        <Routes><Route path="/car/:make/:model" element={<CarDetail />} /></Routes>
      </MemoryRouter>,
    ));
    act(() => defined(Array.from(container.querySelectorAll("button")).find(b => b.textContent === tab)).click());
    expect(container).toHaveTextContent("Band sales 5");
    expect(container).not.toHaveTextContent("unavailable");
  } finally {
    historyState = {};
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
