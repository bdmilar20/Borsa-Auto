import { useCallback, useEffect, useRef, useState } from "react";
import {
  sameLayout,
  type DropZone,
  type GridLayout,
} from "@/lib/dashboardGrid";
import { PANEL_TITLES, type PanelId } from "@/lib/dashboardLayout";
import { eachFrame } from "@/lib/timers";

export type MoveGesture = {
  kind: "move";
  id: PanelId;
  startX: number;
  startY: number;
  active: boolean;
  x: number;
  y: number;
  target: { id: PanelId; zone: DropZone } | null;
  preview: GridLayout | null;
};

export type ResizeGesture = {
  kind: "resize";
  id: PanelId;
  startX: number;
  startY: number;
  right: boolean;
  bottom: boolean;
  start: GridLayout;
  draft: GridLayout;
  x: number;
  y: number;
};

export type Gesture = MoveGesture | ResizeGesture;

export interface GridMetrics {
  left: number;
  top: number;
  colWidth: number;
  colPitch: number;
  rowPitch: number;
}

const DRAG_THRESHOLD = 4;
const SCROLL_EDGE = 64;

export function useDashboardGridGesture({
  editing,
  layout,
  onChange,
  metrics,
  dropAt,
  resizePanel,
  describePlacement,
  onAnnounce,
}: {
  editing: boolean;
  layout: GridLayout;
  onChange: (next: GridLayout) => void;
  metrics: () => GridMetrics | null;
  dropAt: (id: PanelId, cx: number, cy: number) => Pick<MoveGesture, "target" | "preview">;
  resizePanel: (layout: GridLayout, id: PanelId, edge: "right" | "bottom", delta: number) => GridLayout;
  describePlacement: (item: GridLayout[number]) => string;
  onAnnounce: (message: string) => void;
}) {
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const gestureRef = useRef<Gesture | null>(null);

  const update = useCallback((next: Gesture | null) => {
    gestureRef.current = next;
    setGesture(next);
  }, []);

  useEffect(() => {
    if (!editing) update(null);
  }, [editing, update]);

  const active = gesture !== null;
  useEffect(() => {
    if (!active) return;
    let lastY = 0;

    const onMove = (e: PointerEvent) => {
      const g = gestureRef.current;
      if (!g) return;
      lastY = e.clientY;
      if (g.kind === "move") {
        const moved = Math.hypot(e.clientX - g.startX, e.clientY - g.startY) >= DRAG_THRESHOLD;
        if (!g.active && !moved) return;
        update({ ...g, active: true, x: e.clientX, y: e.clientY, ...dropAt(g.id, e.clientX, e.clientY) });
      } else {
        const m = metrics();
        if (!m) return;
        let next = g.start;
        if (g.right) next = resizePanel(next, g.id, "right", Math.round((e.clientX - g.startX) / m.colPitch));
        if (g.bottom) next = resizePanel(next, g.id, "bottom", Math.round((e.clientY - g.startY) / m.rowPitch));
        update({ ...g, x: e.clientX, y: e.clientY, draft: sameLayout(next, g.draft) ? g.draft : next });
      }
    };

    const onUp = () => {
      const g = gestureRef.current;
      update(null);
      if (!g) return;
      const next = g.kind === "move" ? (g.active ? g.preview : null) : g.draft;
      if (next && !sameLayout(next, layout)) {
        onChange(next);
        const item = next.find((it) => it.i === g.id);
        if (item) onAnnounce(`${PANEL_TITLES[g.id]} placed at ${describePlacement(item)}.`);
      }
    };

    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      update(null);
      onAnnounce("Cancelled.");
    };

    const stopScroll = eachFrame(() => {
      const g = gestureRef.current;
      if (g && (g.kind === "resize" || g.active)) {
        const speed =
          lastY < SCROLL_EDGE
            ? -(SCROLL_EDGE - lastY) / 4
            : lastY > window.innerHeight - SCROLL_EDGE
              ? (lastY - (window.innerHeight - SCROLL_EDGE)) / 4
              : 0;
        if (speed !== 0) window.scrollBy(0, speed);
      }
    });

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey, true);
    return () => {
      stopScroll();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [active, describePlacement, dropAt, layout, metrics, onAnnounce, onChange, resizePanel, update]);

  return { gesture, update };
}
