import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { useDashboardGridGesture } from "@/hooks/use-dashboard-grid-gesture";
import { DEFAULT_GRIDS } from "@/lib/dashboardGrid";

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

  it.each(["top", "bottom"])("holds the page still when a resize starts at the %s edge, until the pointer moves", (edge) => {
    const layout = DEFAULT_GRIDS.lg;
    const scrollBy = vi.fn();
    vi.stubGlobal("scrollBy", scrollBy);
    let frame: FrameRequestCallback = () => {};
    vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => {
      frame = next;
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    let latest!: ReturnType<typeof useDashboardGridGesture>;
    const stable = {
      onChange: vi.fn(),
      metrics: () => ({ left: 0, top: 0, colWidth: 100, colPitch: 112, rowPitch: 40 }),
      dropAt: () => ({ target: null, preview: null }),
      onAnnounce: vi.fn(),
    };
    function Probe() {
      latest = useDashboardGridGesture({ editing: true, layout, ...stable });
      return null;
    }
    const root = createRoot(document.createElement("div"));
    try {
      act(() => root.render(createElement(Probe)));
      const y = edge === "top" ? 60 : window.innerHeight - 60;
      act(() =>
        latest.update({ kind: "resize", id: "index", startX: 10, startY: y, right: false, bottom: true, start: layout, draft: layout, x: 10, y }),
      );
      act(() => frame(0));
      expect(scrollBy).not.toHaveBeenCalled();
      const inward = edge === "top" ? -10 : 10;
      act(() => void window.dispatchEvent(new MouseEvent("pointermove", { clientX: 10, clientY: y + inward })));
      act(() => frame(0));
      expect(Math.sign(scrollBy.mock.calls[0]?.[1])).toBe(Math.sign(inward));
    } finally {
      act(() => root.unmount());
      vi.unstubAllGlobals();
    }
  });

  it("holds the page still when a resize starts, and saves the changed layout when the browser cancels", () => {
    const layout = DEFAULT_GRIDS.lg;
    const onChange = vi.fn();
    const scrollBy = vi.fn();
    vi.stubGlobal("scrollBy", scrollBy);
    let frame: FrameRequestCallback = () => {};
    vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => {
      frame = next;
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    let latest!: ReturnType<typeof useDashboardGridGesture>;
    const metrics = () => ({ left: 0, top: 0, colWidth: 100, colPitch: 112, rowPitch: 40 });
    const dropAt = () => ({ target: null, preview: null });
    const onAnnounce = vi.fn();
    function Probe() {
      latest = useDashboardGridGesture({ editing: true, layout, onChange, metrics, dropAt, onAnnounce });
      return null;
    }
    const root = createRoot(document.createElement("div"));
    try {
      act(() => root.render(createElement(Probe)));
      const y = window.innerHeight / 2;
      act(() =>
        latest.update({ kind: "resize", id: "index", startX: 10, startY: y, right: false, bottom: true, start: layout, draft: layout, x: 10, y }),
      );
      act(() => frame(0));
      expect(scrollBy).not.toHaveBeenCalled();

      act(() => void window.dispatchEvent(new MouseEvent("pointermove", { clientX: 10, clientY: y + 80 })));
      const draft = latest.gesture?.kind === "resize" ? latest.gesture.draft : layout;
      expect(draft).not.toEqual(layout);
      act(() => void window.dispatchEvent(new Event("pointercancel")));
      expect(latest.gesture).toBeNull();
      expect(onChange).toHaveBeenCalledExactlyOnceWith(draft);
    } finally {
      act(() => root.unmount());
      vi.unstubAllGlobals();
    }
  });
});
