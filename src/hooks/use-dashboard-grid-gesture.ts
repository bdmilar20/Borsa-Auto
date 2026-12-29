import { useCallback, useEffect, useRef, useState } from "react";
import {
  describePlacement,
  resizePanel,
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
  onAnnounce,
}: {
  editing: boolean;
  layout: GridLayout;
  onChange: (next: GridLayout) => void;
  metrics: () => GridMetrics | null;
  dropAt: (id: PanelId, cx: number, cy: number) => Pick<MoveGesture, "target" | "preview">;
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
    const onMove = (e: PointerEvent) => {
      const g = gestureRef.current;
      if (!g) return;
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

    const onCancel = () => update(null);

    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      update(null);
      onAnnounce("Cancelled.");
    };

    const stopScroll = eachFrame(() => {
      const g = gestureRef.current;
      const moving = g && (g.kind === "move" ? g.active : g.x !== g.startX || g.y !== g.startY);
      if (g && moving) {
        const speed =
          g.y < SCROLL_EDGE
            ? -(SCROLL_EDGE - g.y) / 4
            : g.y > window.innerHeight - SCROLL_EDGE
              ? (g.y - (window.innerHeight - SCROLL_EDGE)) / 4
              : 0;
        if (speed !== 0) window.scrollBy(0, speed);
      }
    });

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey, true);
    return () => {
      stopScroll();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [active, dropAt, layout, metrics, onAnnounce, onChange, update]);

  return { gesture, update };
}
