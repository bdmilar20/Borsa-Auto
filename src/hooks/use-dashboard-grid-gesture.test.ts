import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { useDashboardGridGesture } from "@/hooks/use-dashboard-grid-gesture";
import { DEFAULT_GRIDS, describePlacement, resizePanel } from "@/lib/dashboardGrid";

describe("useDashboardGridGesture", () => {
  it("drops active gesture on Escape and when editing turns false", () => {
    const layout = DEFAULT_GRIDS.lg;
    const onChange = vi.fn();
    const onAnnounce = vi.fn();
    let latest!: ReturnType<typeof useDashboardGridGesture>;

    function Probe({ editing }: { editing: boolean }) {
      latest = useDashboardGridGesture({
        editing,
        layout,
        onChange,
        metrics: () => ({ left: 0, top: 0, colWidth: 100, colPitch: 112, rowPitch: 40 }),
        dropAt: () => ({ target: null, preview: null }),
        resizePanel,
        describePlacement,
        onAnnounce,
      });
      return null;
    }

    const container = document.createElement("div");
    const root = createRoot(container);
    act(() => root.render(createElement(Probe, { editing: true })));

    act(() => {
      latest.update({
        kind: "move",
        id: "index",
        startX: 10,
        startY: 10,
        active: true,
        x: 30,
        y: 30,
        target: null,
        preview: null,
      });
    });
    expect(latest.gesture?.id).toBe("index");

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(latest.gesture).toBeNull();
    expect(onAnnounce).toHaveBeenCalledWith("Cancelled.");

    act(() => {
      latest.update({
        kind: "resize",
        id: "index",
        startX: 10,
        startY: 10,
        right: true,
        bottom: false,
        start: layout,
        draft: layout,
        x: 20,
        y: 10,
      });
    });
    expect(latest.gesture?.kind).toBe("resize");

    act(() => root.render(createElement(Probe, { editing: false })));
    expect(latest.gesture).toBeNull();

    act(() => root.unmount());
  });
});
