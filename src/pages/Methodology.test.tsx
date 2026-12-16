import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import Methodology from "./Methodology";

vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: React.PropsWithChildren) => children }));
vi.mock("@/components/layout/AppFooter", () => ({ default: () => null }));
vi.mock("@/lib/auctionsQueries", () => ({ useCollectorIndex: () => ({ isLoading: true }) }));
vi.mock("@/components/charts/IndexStockChart", () => ({ default: () => null }));
vi.mock("@/lib/collectorIndex", () => ({
  INDEX_NAME: "Test index",
  BASE_LABEL: "Test month",
  INDEX_PARAMS: {
    baseLevel: 127, windowMonths: 7, minWindowSales: 8, minConstituents: 19,
    minRelative: 0.41, maxRelative: 2.31, weightMonths: 17,
  },
}));

it("quotes the shared index parameters while the chart is loading", () => {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<StaticRouter location="/methodology"><Methodology /></StaticRouter>);
  expect(host.querySelector('[aria-label="Loading the index chart"]')).toBeTruthy();
  for (const phrase of [
    "127 = Test month", "7 months, rolling", "8, in both the current and prior window",
    "Minimum models per month19", "0.41 to 2.31", "Sold count over the prior 17 months",
  ]) expect(host.textContent).toContain(phrase);
});
