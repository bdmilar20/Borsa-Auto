import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Coverage from "./Coverage";
import Hero from "./Hero";

const { useCollectorIndex, useCoverageTotals } = vi.hoisted(() => ({
  useCollectorIndex: vi.fn(),
  useCoverageTotals: vi.fn(),
}));

vi.mock("@/lib/auctionsQueries", () => ({ useCollectorIndex }));
vi.mock("@/lib/dataQualityQueries", () => ({ useCoverageTotals, useDataAsOf: () => ({}) }));

const index = { latest: { label: "Nov 2026", constituents: 42 }, points: [{}, {}] };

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
