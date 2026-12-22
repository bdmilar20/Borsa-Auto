import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { toFunnel, toMakeCoverage, toMetrics } from "@/lib/dataQuality";
import DataQuality from "./DataQuality";

vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: React.PropsWithChildren) => children }));
vi.mock("@/components/layout/AppFooter", () => ({ default: () => null }));
let overrides: { alerts?: null | []; freshness?: [] } = {};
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
      ...overrides,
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

it.each([
  [{ alerts: null }, "Its alerts are unavailable right now.", "No ingest job is overdue."],
  [{ alerts: [] }, "No ingest job is overdue.", "Its alerts are unavailable right now."],
  [{ freshness: [] }, "The timings are unavailable right now.", "Every stage is on time."],
] satisfies [typeof overrides, string, string][])("does not turn missing data into good news: %j", (missing, shown, hidden) => {
  overrides = missing;
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<StaticRouter location="/data"><DataQuality /></StaticRouter>);
  overrides = {};
  expect(host).toHaveTextContent(shown);
  expect(host).not.toHaveTextContent(hidden);
});
