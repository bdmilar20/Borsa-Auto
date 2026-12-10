import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import type { PlotRect } from "./ChartBody";
import { nearestIndex, type ChartView } from "./stockChartModel";

/** Pointer travel, in px, before a press becomes a drag. */
const DRAG_THRESHOLD = 4;
/** Pointer distance, in px, within which a sale marker is "hovered". */
const MARKER_REACH = 12;

/**
 * Hover, drag-to-measure and keyboard reading for the stock chart. Returns the
 * hovered month and measuring anchor as indexes into `view.times`, the
 * hovered sale as an index into `view.dots`, and the handlers and ref for the
 * chart box.
 */
export function useChartPointer(view: ChartView | null) {
  const [plot, setPlot] = useState<PlotRect | null>(null);
  const onPlot = useCallback(
    (r: PlotRect) =>
      setPlot((prev) =>
        prev &&
        prev.x === r.x &&
        prev.y === r.y &&
        prev.width === r.width &&
        prev.height === r.height
          ? prev
          : r,
      ),
    [],
  );
  const [hover, setHover] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [markerHover, setMarkerHover] = useState<number | null>(null);
  const drag = useRef<{ x: number; idx: number; id: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // A new window invalidates indexes held against the old one.
  useEffect(() => {
    setHover(null);
    setAnchor(null);
    setMeasuring(false);
    setMarkerHover(null);
    drag.current = null;
  }, [view?.times]);

  const xToIndex = (clientX: number): { idx: number; x: number } | null => {
    if (!view || !plot || !boxRef.current) return null;
    const rect = boxRef.current.getBoundingClientRect();
    const x = Math.min(Math.max(clientX - rect.left, plot.x), plot.x + plot.width);
    const [d0, d1] = view.xDomain;
    const t = d0 + ((x - plot.x) / plot.width) * (d1 - d0);
    return { idx: nearestIndex(view.times, t), x };
  };

  /** Index into `view.dots` of the sale within reach of the pointer, if any. */
  const nearestDot = (x: number, y: number): number | null => {
    if (!view || !plot || view.dots.length === 0) return null;
    const [d0, d1] = view.xDomain;
    let best: number | null = null;
    let bestD = MARKER_REACH;
    view.dots.forEach((m, i) => {
      const mx = plot.x + ((m.ms - d0) / (d1 - d0)) * plot.width;
      const my =
        plot.y + (1 - (m.v - view.yDomain[0]) / (view.yDomain[1] - view.yDomain[0])) * plot.height;
      const dist = Math.hypot(mx - x, my - y);
      if (dist <= bestD) {
        bestD = dist;
        best = i;
      }
    });
    return best;
  };

  const inPlot = (e: PointerEvent) => {
    if (!plot || !boxRef.current) return false;
    const rect = boxRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    return x >= plot.x && x <= plot.x + plot.width && y >= plot.y && y <= plot.y + plot.height;
  };

  const onPointerDown = (e: PointerEvent) => {
    if (!view || e.button !== 0) return;
    const hit = xToIndex(e.clientX);
    if (!hit) return;
    setHover(hit.idx);
    if (e.pointerType === "touch") return; // touch scrubs rather than measuring
    if (!inPlot(e)) return;
    drag.current = { x: hit.x, idx: hit.idx, id: e.pointerId };
    setAnchor(hit.idx);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    const hit = xToIndex(e.clientX);
    if (!hit) return;
    setHover(hit.idx);
    if (boxRef.current) {
      const rect = boxRef.current.getBoundingClientRect();
      const y = e.clientY - rect.top;
      setMarkerHover(drag.current ? null : nearestDot(e.clientX - rect.left, y));
    }
    const d = drag.current;
    if (d && !measuring && Math.abs(hit.x - d.x) > DRAG_THRESHOLD) setMeasuring(true);
  };

  const endDrag = (e: PointerEvent) => {
    const d = drag.current;
    if (d && e.currentTarget.hasPointerCapture?.(d.id)) e.currentTarget.releasePointerCapture(d.id);
    drag.current = null;
    setAnchor(null);
    setMeasuring(false);
    if (e.pointerType === "touch") setHover(null);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!view) return;
    const last = view.times.length - 1;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const from = hover ?? last;
      setHover(Math.min(last, Math.max(0, from + (e.key === "ArrowLeft" ? -1 : 1))));
    } else if (e.key === "Home") setHover(0);
    else if (e.key === "End") setHover(last);
    else if (e.key === "Escape") setHover(null);
  };

  const onPointerLeave = (e: PointerEvent) => {
    if (!drag.current) setHover(null);
    if (e.pointerType === "touch") setHover(null);
  };

  return {
    plot,
    onPlot,
    hover,
    anchor,
    measuring,
    markerHover,
    boxRef,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onPointerLeave,
      onKeyDown,
      onBlur: () => setHover(null),
    },
  };
}
