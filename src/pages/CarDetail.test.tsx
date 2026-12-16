import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Route, Routes, StaticRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import CarDetail from "./CarDetail";

vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/lib/auctionsQueries", () => ({
  useDormantModel: () => ({}),
  useMarketModels: () => ({
    data: [
      { id: "honda/nsx-r", make: "Honda", model: "NSX R", avgPrice: 100 },
      { id: "acura/nsx-t", make: "Acura", model: "NSX T", avgPrice: 200 },
    ].map((variant) => ({ ...variant, parentId: "acura/nsx", lastSaleDate: "2026-01-01", auctionVolume: 1, totalSales: 1 })),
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
