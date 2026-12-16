import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { toFunnel, toMakeCoverage, toMetrics } from "@/lib/dataQuality";
import DataQuality from "./DataQuality";

vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: React.PropsWithChildren) => children }));
vi.mock("@/components/layout/AppFooter", () => ({ default: () => null }));
vi.mock("@/lib/dataQualityQueries", () => ({
  useDataQuality: () => ({
    data: {
      funnel: toFunnel([
        { stage: "index", n: 75, priced_flag_disagrees: 0, reason_disagrees: 0 },
        { stage: "reserve_not_met", n: 25, priced_flag_disagrees: 0, reason_disagrees: 0 },
      ]),
      years: [], makes: toMakeCoverage([]), currencies: [], metrics: toMetrics([]), freshness: [],
      alerts: [
        { id: 1, label: "Daily", openedAt: new Date("2026-09-01"), resolvedAt: null, dispatches: 1, lastDispatchStatus: 202 },
        { id: 2, label: "Live", openedAt: new Date("2026-08-01"), resolvedAt: new Date("2026-08-02"), dispatches: 0 },
      ],
    },
  }),
}));

it("encodes result shares by neutral bar length and separates ongoing from resolved alerts", () => {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<StaticRouter location="/data"><DataQuality /></StaticRouter>);
  const widths = Array.from(host.querySelectorAll<HTMLElement>("td .bg-muted-foreground"), bar => bar.style.width);
  expect(widths).toEqual(expect.arrayContaining(["25%", "75%"]));
  expect(host).toHaveTextContent("Daily is overdue right now.");
  expect(host.querySelector('[data-alert="open"]')).toHaveTextContent("Daily2026-09-01 00:00 UTCOpenRestarted once");
  expect(host.querySelector('[data-alert="resolved"]')).toHaveTextContent("2026-08-02 00:00 UTC");
});
