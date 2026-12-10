import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { GripVertical } from "lucide-react";
import { PanelChromeContext, PanelFrameContext, type PanelChrome } from "@/components/dashboard/panelFrame";
import {
  GRID_COLS,
  GRID_GAP,
  GRID_ROW,
  canResizeRight,
  describePlacement,
  dropZoneAt,
  itemAt,
  movePanel,
  neighbour,
  readingOrder,
  resizePanel,
  rowsToPx,
  sameLayout,
  swapPanels,
  type DropZone,
  type GridItem,
  type GridLayout,
} from "@/lib/dashboardGrid";
import { PANEL_TITLES, type PanelId } from "@/lib/dashboardLayout";
import { cn } from "@/lib/utils";

interface DashboardGridProps {
  layout: GridLayout;
  editing: boolean;
  onChange: (next: GridLayout) => void;
  renderPanel: (id: PanelId) => ReactNode;
}

type MoveGesture = {
  kind: "move";
  id: PanelId;
  startX: number;
  startY: number;
  /** Past the drag threshold; before that a press is still a click. */
  active: boolean;
  x: number;
  y: number;
  target: { id: PanelId; zone: DropZone } | null;
  preview: GridLayout | null;
};
type ResizeGesture = {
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
type Gesture = MoveGesture | ResizeGesture;

const DRAG_THRESHOLD = 4;
const SCROLL_EDGE = 64;
const INTERACTIVE = 'button, a, input, select, textarea, label, [role="button"], [role="link"], [role="tab"]';

const gridStyle: CSSProperties = {
  gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))`,
  gridAutoRows: `${GRID_ROW}px`,
  gap: `${GRID_GAP}px`,
};

const placement = (it: GridItem): CSSProperties => ({
  gridColumn: `${it.x + 1} / span ${it.w}`,
  gridRow: `${it.y + 1} / span ${it.h}`,
});

const KEY_DIRECTION: Record<string, "left" | "right" | "up" | "down"> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};

/**
 * The dashboard as a tiling grid (see `dashboardGrid.ts` for the rules).
 *
 * Normal mode is a static CSS grid: nothing listens for drags, so nothing
 * moves by accident. In edit mode each panel's header is a drag handle and its
 * right and bottom edges resize it.
 *
 * - Drag a header onto another panel: the middle swaps the two, an edge splits
 *   that panel. While dragging, every panel that would move is outlined where
 *   it will land, so the result is visible before the drop.
 * - Drag an edge: the shared edge moves, live, snapping to whole cells.
 * - Keyboard: the grip in each header takes focus; arrow keys swap with the
 *   neighbour in that direction, Shift + arrows resize.
 *
 * Built on CSS grid placement rather than a layout library: the static
 * dashboard needs no measuring or JavaScript positioning (no layout shift on
 * load), and the editing rules are a small pure module with its own tests.
 */
const DashboardGrid = ({ layout, editing, onChange, renderPanel }: DashboardGridProps) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const gripRefs = useRef(new Map<PanelId, HTMLButtonElement>());
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const [announcement, setAnnouncement] = useState("");
  /** Grip to refocus once a keyboard move has re-rendered the grid. */
  const refocus = useRef<PanelId | null>(null);

  const update = useCallback((next: Gesture | null) => {
    gestureRef.current = next;
    setGesture(next);
  }, []);

  // Leaving edit mode mid-gesture drops the gesture.
  useEffect(() => {
    if (!editing) update(null);
  }, [editing, update]);

  /** Grid geometry in viewport px, read fresh because the page may scroll mid-drag. */
  const metrics = useCallback(() => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const colWidth = (rect.width - GRID_GAP * (GRID_COLS - 1)) / GRID_COLS;
    return { left: rect.left, top: rect.top, colWidth, colPitch: colWidth + GRID_GAP, rowPitch: GRID_ROW + GRID_GAP };
  }, []);

  const rectOf = useCallback(
    (it: GridItem) => {
      const m = metrics();
      if (!m) return null;
      return {
        left: it.x * m.colPitch,
        top: it.y * m.rowPitch,
        width: it.w * m.colWidth + (it.w - 1) * GRID_GAP,
        height: rowsToPx(it.h),
      };
    },
    [metrics],
  );

  /** What dropping the dragged panel at a viewport point would do. */
  const dropAt = useCallback(
    (id: PanelId, cx: number, cy: number): Pick<MoveGesture, "target" | "preview"> => {
      const m = metrics();
      if (!m) return { target: null, preview: null };
      const col = Math.floor((cx - m.left + GRID_GAP / 2) / m.colPitch);
      const row = Math.floor((cy - m.top + GRID_GAP / 2) / m.rowPitch);
      const over = col >= 0 && col < GRID_COLS && row >= 0 ? itemAt(layout, col, row) : undefined;
      if (!over || over.i === id) return { target: null, preview: null };
      const left = m.left + over.x * m.colPitch;
      const top = m.top + over.y * m.rowPitch;
      const zone = dropZoneAt(
        (cx - left) / (over.w * m.colWidth + (over.w - 1) * GRID_GAP),
        (cy - top) / rowsToPx(over.h),
      );
      return { target: { id: over.i, zone }, preview: movePanel(layout, id, over.i, zone) };
    },
    [layout, metrics],
  );

  // Pointer tracking for the active gesture, plus Escape to cancel and
  // auto-scroll when dragging near the top or bottom of the window.
  const active = gesture !== null;
  useEffect(() => {
    if (!active) return;
    let frame = 0;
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
        if (item) setAnnouncement(`${PANEL_TITLES[g.id]} placed at ${describePlacement(item)}.`);
      }
    };

    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      update(null);
      setAnnouncement("Cancelled.");
    };

    // Scroll while the pointer rests near the window's top or bottom edge.
    const tick = () => {
      const g = gestureRef.current;
      if (g && (g.kind === "resize" || g.active)) {
        const speed =
          lastY < SCROLL_EDGE ? -(SCROLL_EDGE - lastY) / 4 : lastY > window.innerHeight - SCROLL_EDGE ? (lastY - (window.innerHeight - SCROLL_EDGE)) / 4 : 0;
        if (speed !== 0) window.scrollBy(0, speed);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [active, dropAt, layout, metrics, onChange, update]);

  // The page's cursor follows the gesture, and text selection is off meanwhile.
  const cursor =
    gesture?.kind === "resize"
      ? gesture.right && gesture.bottom
        ? "nwse-resize"
        : gesture.right
          ? "col-resize"
          : "row-resize"
      : gesture?.kind === "move" && gesture.active
        ? gesture.target && !gesture.preview
          ? "not-allowed"
          : "grabbing"
        : null;
  useEffect(() => {
    if (!cursor) return;
    const { style } = document.body;
    const prev = [style.cursor, style.userSelect];
    style.cursor = cursor;
    style.userSelect = "none";
    return () => {
      [style.cursor, style.userSelect] = prev;
    };
  }, [cursor]);

  // Keyboard moves re-render the grid in a new reading order; keep focus on the grip.
  useEffect(() => {
    if (!refocus.current) return;
    gripRefs.current.get(refocus.current)?.focus();
    refocus.current = null;
  }, [layout]);

  const startMove = (id: PanelId) => (e: ReactPointerEvent<HTMLElement>) => {
    if (!editing || e.button !== 0) return;
    const el = e.target as HTMLElement;
    if (el.closest(INTERACTIVE) && !el.closest("[data-grid-grip]")) return;
    e.preventDefault();
    update({ kind: "move", id, startX: e.clientX, startY: e.clientY, active: false, x: e.clientX, y: e.clientY, target: null, preview: null });
  };

  const startResize = (id: PanelId, right: boolean, bottom: boolean) => (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    update({ kind: "resize", id, startX: e.clientX, startY: e.clientY, right, bottom, start: layout, draft: layout, x: e.clientX, y: e.clientY });
  };

  const onGripKey = (id: PanelId) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const direction = KEY_DIRECTION[e.key];
    if (!direction) return;
    e.preventDefault();
    const title = PANEL_TITLES[id];
    let next: GridLayout | null;
    if (e.shiftKey) {
      const edge = direction === "left" || direction === "right" ? "right" : "bottom";
      const delta = direction === "left" || direction === "up" ? -1 : 1;
      next = resizePanel(layout, id, edge, delta);
      if (sameLayout(next, layout)) {
        setAnnouncement(`${title} cannot be resized further that way.`);
        return;
      }
    } else {
      const other = neighbour(layout, id, direction);
      if (!other) {
        setAnnouncement(`Nothing ${direction === "up" ? "above" : direction === "down" ? "below" : `to the ${direction}`} of ${title}.`);
        return;
      }
      next = swapPanels(layout, id, other);
      if (!next) {
        setAnnouncement(`${title} does not fit where ${PANEL_TITLES[other]} is.`);
        return;
      }
    }
    refocus.current = id;
    onChange(next);
    const item = next.find((it) => it.i === id);
    if (item) setAnnouncement(`${title}: ${describePlacement(item)}.`);
  };

  const shown = gesture?.kind === "resize" ? gesture.draft : layout;
  const order = useMemo(() => readingOrder(layout), [layout]);
  const byId = new Map(shown.map((it) => [it.i, it]));
  const moving = gesture?.kind === "move" && gesture.active ? gesture : null;
  const resizedItem = gesture?.kind === "resize" ? byId.get(gesture.id) : undefined;
  const resized = gesture?.kind === "resize" && resizedItem ? { item: resizedItem, x: gesture.x + 14, y: gesture.y + 14 } : null;

  return (
    <div ref={boxRef} className="relative grid" style={gridStyle} data-editing={editing || undefined} data-testid="dashboard-grid">
      {order.map((id) => {
        const item = byId.get(id);
        if (!item) return null;
        const chrome: PanelChrome = editing
          ? {
              editing: true,
              onHeaderPointerDown: startMove(id),
              handle: (
                <button
                  type="button"
                  data-grid-grip
                  ref={(el) => {
                    if (el) gripRefs.current.set(id, el);
                    else gripRefs.current.delete(id);
                  }}
                  aria-label={`Move or resize ${PANEL_TITLES[id]}`}
                  aria-describedby="dashboard-grid-help"
                  onKeyDown={onGripKey(id)}
                  className="-ml-1 flex h-6 w-5 shrink-0 cursor-grab items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring active:cursor-grabbing"
                >
                  <GripVertical className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              ),
            }
          : { editing: false };
        return (
          <div
            key={id}
            style={placement(item)}
            data-panel={id}
            data-cell={`${item.x},${item.y},${item.w},${item.h}`}
            className={cn("relative min-h-0 min-w-0 transition-opacity", moving?.id === id && "opacity-30")}
          >
            <PanelChromeContext.Provider value={chrome}>{renderPanel(id)}</PanelChromeContext.Provider>
            {editing && <ResizeHandles item={item} onStart={(r, b) => startResize(id, r, b)} resizing={gesture?.kind === "resize" && gesture.id === id} />}
          </div>
        );
      })}

      {moving && <MovePreview gesture={moving} layout={layout} rectOf={rectOf} />}
      {moving && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-50 border border-foreground/60 bg-popover px-2 py-1 font-mono text-[11px] uppercase tracking-[0.1em] text-foreground"
          style={{ left: moving.x + 14, top: moving.y + 14 }}
        >
          {PANEL_TITLES[moving.id]}
        </div>
      )}
      {resized && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-50 border border-border-hover bg-popover px-2 py-1 font-mono text-[11px] tabular-nums text-foreground"
          style={{ left: resized.x, top: resized.y }}
        >
          {resized.item.w} × {resized.item.h}
        </div>
      )}

      <p id="dashboard-grid-help" className="sr-only">
        Drag the panel by its header to move it. With this grip focused, arrow keys swap the panel with its neighbour
        and Shift with arrow keys resizes it.
      </p>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
};

/**
 * Edge handles, centred in the gap so they sit on the line shared with the
 * neighbour. A short tick shows where each is; the whole edge lights up on
 * hover or while dragging. The grid's own right edge has none.
 */
const ResizeHandles = ({
  item,
  onStart,
  resizing,
}: {
  item: GridItem;
  onStart: (right: boolean, bottom: boolean) => (e: ReactPointerEvent<HTMLElement>) => void;
  resizing: boolean;
}) => {
  const right = canResizeRight(item);
  const line = "bg-border-hover transition-colors group-hover:bg-foreground/70";
  return (
    <>
      {right && (
        <div
          aria-hidden
          data-resize="right"
          onPointerDown={onStart(true, false)}
          className="group absolute -right-[10px] bottom-0 top-0 z-10 w-2 cursor-col-resize touch-none"
        >
          <span className={cn("absolute left-1/2 top-0 h-full w-px -translate-x-1/2 opacity-0 group-hover:opacity-100", line, resizing && "opacity-100")} />
          <span className={cn("absolute left-1/2 top-1/2 h-8 w-[3px] -translate-x-1/2 -translate-y-1/2", line)} />
        </div>
      )}
      <div
        aria-hidden
        data-resize="bottom"
        onPointerDown={onStart(false, true)}
        className="group absolute -bottom-[10px] left-0 right-0 z-10 h-2 cursor-row-resize touch-none"
      >
        <span className={cn("absolute left-0 top-1/2 h-px w-full -translate-y-1/2 opacity-0 group-hover:opacity-100", line, resizing && "opacity-100")} />
        <span className={cn("absolute left-1/2 top-1/2 h-[3px] w-8 -translate-x-1/2 -translate-y-1/2", line)} />
      </div>
      {right && (
        <div
          aria-hidden
          data-resize="corner"
          onPointerDown={onStart(true, true)}
          className="group absolute -bottom-[10px] -right-[10px] z-20 h-4 w-4 cursor-nwse-resize touch-none"
        >
          <span className="absolute left-0 top-0 h-2.5 w-2.5 border-b border-r border-muted-foreground transition-colors group-hover:border-foreground" />
        </div>
      )}
    </>
  );
};

/**
 * Outlines of where things land if the dragged panel is dropped here: the
 * dragged panel solid, any panel it displaces dashed. A drop that would break
 * a minimum size shows the target dashed with a note instead.
 */
const MovePreview = ({
  gesture,
  layout,
  rectOf,
}: {
  gesture: MoveGesture;
  layout: GridLayout;
  rectOf: (it: GridItem) => { left: number; top: number; width: number; height: number } | null;
}) => {
  if (!gesture.target) return null;
  const label = "font-mono text-[11px] uppercase tracking-[0.1em]";
  if (!gesture.preview) {
    const t = layout.find((it) => it.i === gesture.target?.id);
    const r = t && rectOf(t);
    if (!r) return null;
    return (
      <div aria-hidden className="pointer-events-none absolute z-30 flex items-center justify-center border border-dashed border-muted-foreground bg-background/85" style={r}>
        <span className={cn(label, "text-muted-foreground")}>Not enough room here</span>
      </div>
    );
  }
  const before = new Map(layout.map((it) => [it.i, it]));
  const changed = gesture.preview.filter((it) => {
    const b = before.get(it.i);
    return it.i === gesture.id || !b || b.x !== it.x || b.y !== it.y || b.w !== it.w || b.h !== it.h;
  });
  return (
    <>
      {changed.map((it) => {
        const r = rectOf(it);
        if (!r) return null;
        const self = it.i === gesture.id;
        return (
          <div
            key={it.i}
            aria-hidden
            data-preview={it.i}
            className={cn(
              "pointer-events-none absolute z-30 flex flex-col items-start justify-start p-3 transition-[left,top,width,height] duration-100",
              self ? "border border-foreground bg-surface/95" : "border border-dashed border-border-hover bg-background/90",
            )}
            style={r}
          >
            <span className={cn(label, self ? "text-foreground" : "text-muted-foreground")}>{PANEL_TITLES[it.i]}</span>
            <span className="mt-1 font-mono text-[10.5px] tabular-nums text-muted-foreground">
              {it.w} × {it.h}
            </span>
          </div>
        );
      })}
    </>
  );
};

export default DashboardGrid;
