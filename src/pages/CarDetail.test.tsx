import { act, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Route, Routes, StaticRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { defined } from "@/test/defined";
import { getWatchlistIds, commitWatchlist } from "@/lib/watchlist";
import type { AuctionSale } from "@/lib/marketModel";
import CarDetail from "./CarDetail";

vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/lib/auctionsQueries", () => ({
  useDormantModel: (id: string, enabled: boolean) => enabled && id === "honda/beat" ? {
    data: { id, make: "Honda", model: "Beat", totalSales: 3, lastSaleDate: "2018-01-02" },
  } : {},
  useModelSales: () => ({}),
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

vi.mock("@/hooks/use-default-watchlist-sync", () => ({ useDefaultWatchlistSync: () => undefined }));
vi.mock("@/components/car/ModelPhoto", () => ({ default: () => null }));
vi.mock("@/components/car/PriceModelPanel", () => ({ default: () => null }));
vi.mock("@/components/car/MileageScatter", () => ({
  default: ({ sales }: { sales: AuctionSale[] }) => <output>{sales.map(s => s.id).join(",")}</output>,
}));
vi.mock("@/components/car/ValueBandCard", () => ({
  default: ({ band }: { band: { count: number } | null }) => <span>Band sales {band?.count}</span>,
}));
vi.mock("@/lib/salesQueries", () => ({
  useModelSalesHistory: () => ({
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

it("routes the variant breadcrumb through its parent and reads chart, watchlist and two-year sales data", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("localStorage", { setItem: vi.fn() });
  const container = document.createElement("div");
  const root = createRoot(container);
  const original = getWatchlistIds();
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
    act(() => track.click());
    expect(getWatchlistIds()).toContain("honda/nsx-r");
    expect(track).toHaveAttribute("aria-pressed", "true");
    act(() => defined(Array.from(container.querySelectorAll("button")).find(b => b.textContent === "PRICE DRIVERS")).click());
    expect(container.querySelector("output")?.textContent).toBe("1,20,365,600,730");
    expect(container).toHaveTextContent("Band sales 5");
  } finally {
    act(() => root.unmount());
    commitWatchlist(original);
    vi.unstubAllGlobals();
  }
});
