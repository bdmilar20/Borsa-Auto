import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { defined } from "@/test/defined";
import { briefMovers, monthsBefore } from "@/lib/researchBrief";
import Research from "./Research";
import ResearchBrief from "./ResearchBrief";

const { chart, segments, makes, top, models, members } = vi.hoisted(() => ({
  chart: vi.fn(() => null), segments: vi.fn(), makes: vi.fn(), top: vi.fn(), models: vi.fn(), members: vi.fn(),
}));

vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/charts/StockChart", () => ({ default: chart }));
vi.mock("@/components/research/BriefSections", () => ({
  BriefNotes: () => null, MoversSection: () => null, PriceDistribution: () => null,
  ShareActions: () => null, TopSalesTable: () => null,
}));
vi.mock("@/lib/researchBrief", async (original) => ({
  ...await original<typeof import("@/lib/researchBrief")>(),
  briefMovers: vi.fn(() => ({ gainers: [], losers: [] })),
}));
vi.mock("@/lib/auctionsQueries", () => ({ useIndexSegments: segments }));
vi.mock("@/lib/researchQueries", () => ({
  useSummaryStats: () => ({ data: summary }),
  useScopeStats: () => ({ data: stats }),
  useMakeIndexes: makes, useMoverModels: models, useScopeMembers: members,
  useResearchTopSales: top, usePriceBands: () => ({}),
}));

const end = "2026-11-01";
const months = Array.from({ length: 13 }, (_, i) => ({
  start: monthsBefore(end, 12 - i), sold: 60 + i, median: 20000 + i, sellThrough: 80, soldUsd: 1500000, models: 25,
}));
const stats = { months, ttm: { ...defined(months[0]), end, sold: 900 } };
const summary = new Map(Array.from({ length: 13 }, (_, i) => {
  const key = i === 12 ? "Honda" : "Make" + i;
  return [key, { scope: { kind: "make", key }, ttm: { ...stats.ttm, sold: 100 + i } }];
}));
const points = months.map(({ start }, i) => ({ month: start, level: 100 + i, published: true, constituents: 20 }));
const hondaPoints = points.map((point, i) => ({ ...point, level: 100 + 2 * i }));
const honda = { id: "a", make: "Honda" };
const ford = { id: "b", make: "Ford" };
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  root = createRoot(host);
  models.mockReturnValue({ data: [honda, ford] });
  members.mockReturnValue({ data: new Set(["b"]) });
  top.mockReturnValue({});
  makes.mockReturnValue({ data: new Map([["Honda", hondaPoints]]) });
  segments.mockReturnValue({ data: [{ key: "Market", points }, { key: "Blue Chip", points: points.slice(1) }] });
  return () => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  };
});

function render(path: string) {
  act(() => root.render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/research" element={<Research />} />
        <Route path="/research/:kind/:slug?" element={<ResearchBrief />} />
      </Routes>
    </MemoryRouter>,
  ));
}

it("ranks the top twelve makes by trailing sales and distinguishes loading from a thin basket", () => {
  makes.mockReturnValueOnce({ isLoading: true });
  render("/research");
  const rows = () => host.querySelectorAll('[aria-label="Make briefs"] tbody tr');
  expect(rows()).toHaveLength(12);
  expect(rows()[0].textContent).toContain("Honda");
  expect(rows()[0].lastChild?.textContent).toBe("Loading");
  expect(rows()[11].textContent).toContain("Make1");
  expect(host.textContent).toContain("20.0% vs November 2025");
  act(() => defined(host.querySelector("button")).click());
  expect(rows()).toHaveLength(13);
  expect(rows()[12].textContent).toContain("Make0");
  expect(rows()[12].lastChild?.textContent).toContain("Not quoted");
  expect(rows()[0].lastChild?.textContent).toContain("24.0%");
});

it.each(["2020-12", "2026-12", "2026-13", "bad"])("rejects market month %s", slug => {
  render("/research/market/" + slug);
  expect(host.querySelector("h1")?.textContent).toBe("No brief here");
});

it.each(["/research/market", "/research/market/latest"])("uses the complete month and dashboard series on %s", path => {
  render(path);
  expect(top).toHaveBeenCalledWith(expect.objectContaining({ kind: "market" }), end);
  expect(briefMovers).toHaveBeenCalledWith([honda, ford], end, 12);
  expect(chart.mock.lastCall).toEqual(expect.arrayContaining([expect.objectContaining({
    label: "Borsa Collector Car Index", points: points.map(p => ({ t: p.month, v: p.level })),
    volume: expect.arrayContaining([{ t: end, v: 72 }]), volumeLabel: "sold",
  })]));
});

it("cuts off the median, volume, top sales and movers at the requested month", () => {
  render("/research/market/2026-10");
  const month = "2026-10-01";
  expect(top).toHaveBeenCalledWith(expect.anything(), month);
  expect(briefMovers).toHaveBeenCalledWith([honda, ford], month, 12);
  expect(chart.mock.lastCall).toEqual(expect.arrayContaining([expect.objectContaining({
    label: "Median sale price by month",
    points: months.slice(0, -1).map(m => ({ t: m.start, v: m.median })),
    volume: expect.not.arrayContaining([{ t: end, v: 72 }]),
  })]));
  expect(host.textContent).not.toContain("Too few");
});

it("uses the make index and restricts movers to that make", () => {
  render("/research/make/honda");
  expect(makes).toHaveBeenCalledWith(["Honda"]);
  expect(briefMovers).toHaveBeenCalledWith([honda], end, 12);
  expect(host.textContent).toContain("124.00");
  expect(chart.mock.lastCall).toEqual(expect.arrayContaining([expect.objectContaining({
    label: "Borsa Honda Index", points: hondaPoints.map(p => ({ t: p.month, v: p.level })),
  })]));
});

it("uses segment membership and explains a thin segment basket", () => {
  render("/research/segment/blue-chip");
  expect(briefMovers).toHaveBeenCalledWith([ford], end, 12);
  expect(host.textContent).toContain("Too few Blue Chip models");
  expect(chart.mock.lastCall).toEqual(expect.arrayContaining([expect.objectContaining({
    volume: expect.arrayContaining([{ t: end, v: 72 }]), label: "Median sale price by month",
  })]));
});

it.each([
  ["index", segments], ["models", models], ["top sales", top], ["membership", members],
] as const)("holds the summary until %s settles", (_, hook) => {
  hook.mockReturnValueOnce({ isLoading: true });
  render("/research/segment/blue-chip");
  expect(host.querySelector('[aria-label="Summary"] [aria-busy]')).toBeTruthy();
  expect(host.querySelector('[data-testid="brief-narrative"]')).toBeNull();
  render("/research/segment/blue-chip");
  expect(host.querySelector('[data-testid="brief-narrative"]')?.textContent).toContain("Too few");
});

it("allows the first comparable month without a previous link", () => {
  render("/research/market/2021-01");
  expect(top).toHaveBeenCalledWith(expect.anything(), "2021-01-01");
  const links = host.querySelectorAll('[aria-label="Other months"] a');
  expect(links).toHaveLength(1);
  expect(links[0]).toHaveAttribute("href", "/research/market/2021-02");
});

it("quotes the matching published segment instead of the headline market", () => {
  segments.mockReturnValue({ data: [
    { key: "Market", points },
    { key: "Blue Chip", points: points.map(p => ({ ...p, level: p.level + 30 })) },
  ] });
  render("/research/segment/blue-chip");
  expect(host.textContent).toContain("142.00");
  expect(chart.mock.lastCall).toEqual(expect.arrayContaining([expect.objectContaining({
    label: "Blue Chip Index", points: expect.arrayContaining([{ t: end, v: 142 }]),
  })]));
});

it("does not blame a thin basket when the indexes fail to load", () => {
  makes.mockReturnValue({ isLoadingError: true });
  segments.mockReturnValue({ isLoadingError: true });
  render("/research");
  expect(host).toHaveTextContent("Index unavailable");
  expect(host).not.toHaveTextContent("basket too thin");
});
