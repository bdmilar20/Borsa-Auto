import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import SiteHeader from "./SiteHeader";
import SiteFooter from "./SiteFooter";
import { APP_URL, CONTACT_EMAIL, DATA_SOURCE_URL, FOUNDED_YEAR, LEGAL_ENTITY } from "../config";
import Coverage from "./Coverage";
import Hero from "./Hero";

const { useCollectorIndex, useCoverageTotals } = vi.hoisted(() => ({
  useCollectorIndex: vi.fn(),
  useCoverageTotals: vi.fn(),
}));

vi.mock("@/lib/auctionsQueries", () => ({ useCollectorIndex }));
vi.mock("@/lib/dataQualityQueries", () => ({ useCoverageTotals, useDataAsOf: () => ({}) }));

vi.mock("@/components/charts/IndexStockChart", () => ({
  default: ({ index }: { index: { latest: { level: number } } }) => <output>{index.latest.level}</output>,
}));

const index = { latest: { level: 137.5, label: "Nov 2026", constituents: 42 }, points: [{}, {}] };

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  root = createRoot(container);
  return () => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  };
});

describe("Coverage", () => {
  it("starts observing only once figures arrive and reveals the observed grid", () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    let reveal: () => void = () => { throw new Error("Missing observer"); };
    vi.stubGlobal("IntersectionObserver", class {
      observe = observe;
      disconnect = disconnect;
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        reveal = () => callback([{ isIntersecting: true }]);
      }
    });
    useCoverageTotals.mockReturnValue({ isError: true });
    useCollectorIndex.mockReturnValue({ isError: true });
    act(() => root.render(<Coverage />));
    expect(container.firstChild).toBeNull();
    expect(observe).not.toHaveBeenCalled();
    useCoverageTotals.mockReturnValue({ data: { results: 321, priced: 201 } });
    useCollectorIndex.mockReturnValue({ data: index });
    act(() => root.render(<Coverage />));
    expect(observe).toHaveBeenCalledWith(container.querySelector(".opacity-0"));
    act(reveal);
    expect(disconnect).toHaveBeenCalled();
    expect(Array.from(container.querySelectorAll(".opacity-100 dd"), node => node.textContent))
      .toEqual(["321", "201", "42", "2"]);
  });

  it("reveals only positive totals when they arrive after an empty render and the index fails", () => {
    useCollectorIndex.mockReturnValue({ isError: true });
    useCoverageTotals.mockReturnValue({ isLoading: true });
    act(() => root.render(<Coverage />));
    expect(container.firstChild).toBeNull();

    useCoverageTotals.mockReturnValue({ data: { results: 123, priced: 0, firstYear: 2014 } });
    act(() => root.render(<Coverage />));
    expect(container.querySelector(".opacity-100 dt")?.textContent).toContain("results since 2014");
    expect(container.querySelector("dd")?.textContent).toBe("123");
    expect(container.querySelectorAll("dd")).toHaveLength(1);
  });

  it("keeps only the latest constituent count and history length when totals fail", () => {
    useCollectorIndex.mockReturnValue({ data: index });
    useCoverageTotals.mockReturnValue({ isError: true });
    act(() => root.render(<Coverage />));
    expect(Array.from(container.querySelectorAll("dt, dd"), node => node.textContent)).toEqual([
      "Models in the index · Nov 2026", "42", "Months of index history", "2",
    ]);
  });
});

describe("Hero", () => {
  it("renders the returned collector index in the lazy chart with source credit", async () => {
    useCollectorIndex.mockReturnValue({ data: index });
    await act(async () => root.render(<Hero />));
    expect(container.querySelector("output")?.textContent).toBe("137.5");
    expect(container.textContent).toContain("Source: Bring a Trailer");
  });

  it.each([undefined, index])("drops the loading panel on error and keeps the headline (cached data %j)", (data) => {
    useCollectorIndex.mockReturnValue({ isLoading: true });
    act(() => root.render(<Hero />));
    expect(container.textContent).toContain("Source:");

    useCollectorIndex.mockReturnValue({ isLoading: false, isError: true, data });
    act(() => root.render(<Hero />));
    expect(container.textContent).not.toContain("Source:");
    expect(container.querySelector("h1")).not.toBeNull();
  });
});

it("sends authentication and public data links to the app and keeps legal pages on site", () => {
  act(() => root.render(<MemoryRouter><SiteHeader /><SiteFooter /></MemoryRouter>));
  const links = Array.from(container.querySelectorAll("a"), a => a.getAttribute("href"));
  expect(links).toEqual(expect.arrayContaining([
    `${APP_URL}/login`, `${APP_URL}/login?mode=signup`, `${APP_URL}/methodology`,
    `${APP_URL}/data`, `${APP_URL}/research`, "/privacy", "/terms", DATA_SOURCE_URL, `mailto:${CONTACT_EMAIL}`,
  ]));
  expect(container.textContent).toContain(`© ${FOUNDED_YEAR} ${LEGAL_ENTITY}`);
});
