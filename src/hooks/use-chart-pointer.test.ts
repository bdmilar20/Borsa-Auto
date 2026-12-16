import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { buildView, type ChartView } from "@/components/charts/stockChartModel";
import { useChartPointer } from "@/hooks/use-chart-pointer";

function makeView(times: number[]): ChartView {
  const prepared = [times.map((ms, i) => ({ ms, v: 100 + i * 10 }))];
  const view = buildView({
    allTimes: times,
    months: 12,
    prepared,
    inputs: [{ id: "s1", name: "Index", points: [] }],
    percent: false,
    isMulti: false,
    markerRows: [],
    compact: false,
    hasVolume: false,
  });
  if (!view) throw new Error("Expected view");
  return view;
}

describe("useChartPointer", () => {
  it("navigates via keyboard and resets state when view.times changes", () => {
    const v1 = makeView([1_700_000_000_000, 1_702_592_000_000, 1_705_270_400_000]);
    const v2 = makeView([1_705_270_400_000, 1_707_948_800_000]);
    let latest!: ReturnType<typeof useChartPointer>;

    function Probe({ view }: { view: ChartView | null }) {
      latest = useChartPointer(view);
      return createElement("div", { ref: latest.boxRef, tabIndex: 0, ...latest.handlers });
    }

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => root.render(createElement(Probe, { view: v1 })));

    expect(latest.hover).toBeNull();
    const box = container.firstElementChild as HTMLDivElement;

    act(() => {
      box.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
    });
    expect(latest.hover).toBe(0);

    act(() => {
      box.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(latest.hover).toBe(1);

    act(() => root.render(createElement(Probe, { view: v2 })));
    expect(latest.hover).toBeNull();
    expect(latest.anchor).toBeNull();
    expect(latest.measuring).toBe(false);

    act(() => root.unmount());
    container.remove();
  });
});
