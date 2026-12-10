/**
 * The dashboard's tiling grid: a pure layout engine over 12 columns of
 * fixed-height rows.
 *
 * A layout is a perfect tiling: every panel is a rectangle of whole cells, no
 * two overlap, and every cell from the top of the grid to its bottom edge is
 * covered. Every operation here takes a tiling and returns a tiling, which is
 * what makes the dashboard feel like a tiling window manager rather than a
 * page of floating cards:
 *
 *   - Resizing moves a shared edge. Dragging the edge between two panels grows
 *     one and shrinks the other (i3, Hyprland, TradingView's multi-chart
 *     dividers). Dragging the bottom of a row that runs the whole width grows
 *     the row and pushes everything below it down, as Grafana does.
 *   - Moving swaps or splits. Dropping a panel on the middle of another trades
 *     their places (Datadog); dropping it on an edge splits that panel and the
 *     space the mover left behind is absorbed by its neighbours.
 *   - Hiding absorbs the panel's space into a neighbour; showing adds it back
 *     as a full-width row at the bottom.
 *
 * Stored layouts are untrusted (older builds, other devices, hand edits), so
 * every read goes through `sanitizeGrid`, which always returns a valid tiling
 * of exactly the visible panels.
 */

import { PANEL_IDS, type PanelId } from "@/lib/dashboardLayout";

export const GRID_COLS = 12;
/** Height of one row track, in px. Small, so panel heights snap finely. */
export const GRID_ROW = 16;
/** Gap between tracks, in px, both ways. */
export const GRID_GAP = 12;
/** No panel grows taller than this many rows. */
export const GRID_MAX_ROWS = 60;

/**
 * Below `lg` the dashboard is one column of panels at their natural height and
 * cannot be edited. `lg` and `xl` each keep their own layout, since what fits
 * a laptop is not what fits a 27-inch screen.
 */
export type GridBreakpoint = "lg" | "xl";
export const GRID_BREAKPOINTS: Record<GridBreakpoint, number> = { lg: 1024, xl: 1920 };

export interface GridItem {
  i: PanelId;
  x: number;
  y: number;
  w: number;
  h: number;
}
export type GridLayout = GridItem[];
export type StoredGrids = Partial<Record<GridBreakpoint, GridLayout>>;

/**
 * The smallest each panel can be, in columns and rows, before its content
 * stops reading: the index needs room for the level, the chart and the stat
 * strip; a list needs its header and a few rows.
 */
export const PANEL_MIN: Record<PanelId, { w: number; h: number }> = {
  index: { w: 5, h: 16 },
  watchlist: { w: 3, h: 8 },
  movers: { w: 4, h: 8 },
  indexes: { w: 3, h: 10 },
  heatmap: { w: 4, h: 12 },
  screener: { w: 5, h: 12 },
};

/** Panel height in px for a span of `h` rows. */
export const rowsToPx = (h: number) => h * GRID_ROW + (h - 1) * GRID_GAP;

export const DEFAULT_GRIDS: Record<GridBreakpoint, GridLayout> = {
  // Laptop: index beside the watchlist; movers over the heat map beside a tall
  // column of segment indexes (their list plus a chart); the screener below.
  lg: [
    { i: "index", x: 0, y: 0, w: 8, h: 22 },
    { i: "watchlist", x: 8, y: 0, w: 4, h: 22 },
    { i: "movers", x: 0, y: 22, w: 8, h: 13 },
    { i: "indexes", x: 8, y: 22, w: 4, h: 35 },
    { i: "heatmap", x: 0, y: 35, w: 8, h: 22 },
    { i: "screener", x: 0, y: 57, w: 12, h: 28 },
  ],
  // Large screens: three across the top, then movers (ten a side at this
  // width) beside the heat map, then the screener.
  xl: [
    { i: "index", x: 0, y: 0, w: 6, h: 29 },
    { i: "watchlist", x: 6, y: 0, w: 3, h: 29 },
    { i: "indexes", x: 9, y: 0, w: 3, h: 29 },
    { i: "movers", x: 0, y: 29, w: 6, h: 22 },
    { i: "heatmap", x: 6, y: 29, w: 6, h: 22 },
    { i: "screener", x: 0, y: 51, w: 12, h: 28 },
  ],
};

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const clone = (layout: readonly GridItem[]): GridLayout => layout.map((it) => ({ ...it }));
const byPosition = (a: GridItem, b: GridItem) => a.y - b.y || a.x - b.x;
const spansOverlap = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1;

export const overlaps = (a: GridItem, b: GridItem) =>
  spansOverlap(a.x, a.x + a.w, b.x, b.x + b.w) && spansOverlap(a.y, a.y + a.h, b.y, b.y + b.h);

export const layoutBottom = (layout: readonly GridItem[]) =>
  layout.reduce((max, it) => Math.max(max, it.y + it.h), 0);

/** Panels in reading order: top to bottom, then left to right. */
export const readingOrder = (layout: readonly GridItem[]): PanelId[] =>
  [...layout].sort(byPosition).map((it) => it.i);

const covers = (it: GridItem, x: number, y: number) => x >= it.x && x < it.x + it.w && y >= it.y && y < it.y + it.h;

/** The panel covering a cell, if any. */
export const itemAt = (layout: readonly GridItem[], x: number, y: number) =>
  layout.find((it) => covers(it, x, y));

/** True when no panel crosses the horizontal line `y` (it may start or end there). */
const lineIsClean = (layout: readonly GridItem[], y: number) => !layout.some((it) => it.y < y && y < it.y + it.h);

const columnFree = (layout: readonly GridItem[], x: number, y: number, h: number) =>
  !layout.some((it) => x >= it.x && x < it.x + it.w && spansOverlap(y, y + h, it.y, it.y + it.h));

const rowFree = (layout: readonly GridItem[], y: number, x: number, w: number) =>
  !layout.some((it) => y >= it.y && y < it.y + it.h && spansOverlap(x, x + w, it.x, it.x + it.w));

/**
 * In bounds, no overlaps, and no empty cell above the bottom edge.
 * The invariant every operation preserves; tests assert it.
 */
export function isTiling(layout: readonly GridItem[]): boolean {
  const bottom = layoutBottom(layout);
  const cells = new Uint8Array(GRID_COLS * bottom);
  for (const it of layout) {
    if (it.x < 0 || it.y < 0 || it.w < 1 || it.h < 1 || it.x + it.w > GRID_COLS) return false;
    for (let y = it.y; y < it.y + it.h; y++)
      for (let x = it.x; x < it.x + it.w; x++) {
        if (cells[y * GRID_COLS + x]) return false;
        cells[y * GRID_COLS + x] = 1;
      }
  }
  return cells.every((c) => c === 1);
}

// ---------------------------------------------------------------------------
// Repair: compaction and gap filling
// ---------------------------------------------------------------------------

/**
 * Float every panel up as far as it goes, in reading order, pushing any
 * overlapping panel below the one it collides with. Removes vertical gaps and
 * resolves overlaps; may leave holes beside short panels (see `fillGaps`).
 */
export function compact(layout: readonly GridItem[]): GridLayout {
  const placed: GridLayout = [];
  for (const it of clone(layout).sort(byPosition)) {
    const next = { ...it };
    while (next.y > 0 && !placed.some((p) => overlaps({ ...next, y: next.y - 1 }, p))) next.y--;
    let hits = placed.filter((p) => overlaps(next, p));
    while (hits.length > 0) {
      next.y = Math.max(...hits.map((p) => p.y + p.h));
      hits = placed.filter((p) => overlaps(next, p));
    }
    placed.push(next);
  }
  return placed;
}

/**
 * Grow panels into empty cells beside and below them until none are left
 * above the bottom edge: right first, then left, then down. Only panels move
 * into holes; nothing shrinks, so this never breaks a minimum size.
 */
export function fillGaps(layout: readonly GridItem[]): GridLayout {
  const out = clone(layout);
  const bottom = layoutBottom(out);
  for (let pass = 0; pass < 8; pass++) {
    let changed = false;
    for (const it of [...out].sort((a, b) => b.x + b.w - (a.x + a.w))) {
      while (it.x + it.w < GRID_COLS && columnFree(out, it.x + it.w, it.y, it.h)) {
        it.w++;
        changed = true;
      }
    }
    for (const it of [...out].sort((a, b) => a.x - b.x)) {
      while (it.x > 0 && columnFree(out, it.x - 1, it.y, it.h)) {
        it.x--;
        it.w++;
        changed = true;
      }
    }
    for (const it of [...out].sort((a, b) => b.y + b.h - (a.y + a.h))) {
      while (it.y + it.h < bottom && rowFree(out, it.y + it.h, it.x, it.w)) {
        it.h++;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return out;
}

const repair = (layout: readonly GridItem[]) => fillGaps(compact(layout));

// ---------------------------------------------------------------------------
// Sanitising stored layouts
// ---------------------------------------------------------------------------

const isPanelId = (v: unknown): v is PanelId => typeof v === "string" && (PANEL_IDS as readonly string[]).includes(v);
const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

/** Parse a stored layout: known panels once each, whole numbers, clamped to the grid and the minimums. */
function parseItems(raw: unknown): GridLayout {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<PanelId>();
  const out: GridLayout = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const [x, y, w, h] = [int(e.x), int(e.y), int(e.w), int(e.h)];
    if (!isPanelId(e.i) || seen.has(e.i) || x == null || y == null || w == null || h == null) continue;
    seen.add(e.i);
    const min = PANEL_MIN[e.i];
    const cw = clamp(w, min.w, GRID_COLS);
    out.push({ i: e.i, x: clamp(x, 0, GRID_COLS - cw), y: Math.max(0, y), w: cw, h: clamp(h, min.h, GRID_MAX_ROWS) });
  }
  return out;
}

/** Height a panel gets when it has to be placed from scratch. */
const defaultHeight = (id: PanelId) =>
  DEFAULT_GRIDS.lg.find((it) => it.i === id)?.h ?? PANEL_MIN[id].h;

/** Add a panel as a full-width row at the bottom: always a valid tiling. */
export function appendPanel(layout: readonly GridItem[], id: PanelId): GridLayout {
  if (layout.some((it) => it.i === id)) return clone(layout);
  return [...clone(layout), { i: id, x: 0, y: layoutBottom(layout), w: GRID_COLS, h: defaultHeight(id) }];
}

/**
 * A valid tiling of exactly `visible`, from whatever was stored. Falls back to
 * `fallback` (the breakpoint's default) when nothing usable was stored. Hidden
 * panels are removed with their space absorbed by neighbours; visible panels
 * the stored layout does not mention are appended at the bottom.
 */
export function sanitizeGrid(raw: unknown, visible: readonly PanelId[], fallback: readonly GridItem[]): GridLayout {
  const want = new Set(visible);
  const parsed = parseItems(raw);
  let layout = parsed.length > 0 ? parsed : clone(fallback);
  layout = repair(layout);
  for (const it of [...layout]) if (!want.has(it.i)) layout = removePanel(layout, it.i);
  for (const id of visible) layout = appendPanel(layout, id);
  return isTiling(layout) ? layout : repair(layout);
}

// ---------------------------------------------------------------------------
// Operations
// ---------------------------------------------------------------------------

/**
 * Take a panel out and give its space to its neighbours: panels that exactly
 * cover its right or left edge widen; a full-width row closes up; otherwise
 * panels that exactly cover its top or bottom edge grow into it.
 */
export function removePanel(layout: readonly GridItem[], id: PanelId): GridLayout {
  const r = layout.find((it) => it.i === id);
  if (!r) return clone(layout);
  const rest = clone(layout.filter((it) => it.i !== id));

  const absorb = (side: "right" | "left" | "above" | "below") => {
    const horizontal = side === "right" || side === "left";
    const group = rest.filter((it) => {
      if (side === "right") return it.x === r.x + r.w && it.y >= r.y && it.y + it.h <= r.y + r.h;
      if (side === "left") return it.x + it.w === r.x && it.y >= r.y && it.y + it.h <= r.y + r.h;
      if (side === "below") return it.y === r.y + r.h && it.x >= r.x && it.x + it.w <= r.x + r.w;
      return it.y + it.h === r.y && it.x >= r.x && it.x + it.w <= r.x + r.w;
    });
    const covered = group.reduce((sum, it) => sum + (horizontal ? it.h : it.w), 0);
    if (group.length === 0 || covered !== (horizontal ? r.h : r.w)) return false;
    for (const it of group) {
      if (side === "right") it.x = r.x;
      if (side === "below") it.y = r.y;
      if (horizontal) it.w += r.w;
      else it.h += r.h;
    }
    return true;
  };

  if (absorb("right") || absorb("left")) return rest;
  if (r.w === GRID_COLS) return compact(rest);
  if (absorb("above") || absorb("below")) return rest;
  return repair(rest);
}

/**
 * Trade two panels' places. Neighbours in one row (same top and height) swap
 * order and keep their widths; neighbours in one column swap order and keep
 * their heights; anything else trades rectangles, which needs each to fit the
 * other's minimum. Null when the swap is not possible.
 */
export function swapPanels(layout: readonly GridItem[], id: PanelId, targetId: PanelId): GridLayout | null {
  if (id === targetId) return null;
  const out = clone(layout);
  const a = out.find((it) => it.i === id);
  const b = out.find((it) => it.i === targetId);
  if (!a || !b) return null;

  if (a.y === b.y && a.h === b.h && (a.x + a.w === b.x || b.x + b.w === a.x)) {
    const left = Math.min(a.x, b.x);
    if (a.x < b.x) [b.x, a.x] = [left, left + b.w];
    else [a.x, b.x] = [left, left + a.w];
    return out;
  }
  if (a.x === b.x && a.w === b.w && (a.y + a.h === b.y || b.y + b.h === a.y)) {
    const top = Math.min(a.y, b.y);
    if (a.y < b.y) [b.y, a.y] = [top, top + b.h];
    else [a.y, b.y] = [top, top + a.h];
    return out;
  }

  const ma = PANEL_MIN[a.i];
  const mb = PANEL_MIN[b.i];
  if (b.w < ma.w || b.h < ma.h || a.w < mb.w || a.h < mb.h) return null;
  const { x, y, w, h } = a;
  Object.assign(a, { x: b.x, y: b.y, w: b.w, h: b.h });
  Object.assign(b, { x, y, w, h });
  return out;
}

/** Where on a target panel a dragged panel is dropped. */
export type DropZone = "center" | "left" | "right" | "top" | "bottom";

/**
 * Which zone a point falls in, from its position inside the target as
 * fractions of the target's width and height: the outer quarter on each side
 * splits, the middle swaps.
 */
export function dropZoneAt(fx: number, fy: number): DropZone {
  const edges: [DropZone, number][] = [
    ["left", fx],
    ["right", 1 - fx],
    ["top", fy],
    ["bottom", 1 - fy],
  ];
  const [zone, distance] = edges.reduce((best, e) => (e[1] < best[1] ? e : best));
  return distance < 0.25 ? zone : "center";
}

/**
 * Move a panel onto another. The middle swaps (`swapPanels`). An edge splits
 * the target: left and right halve its width (the mover keeps its own width
 * where it fits); top and bottom halve its height. When the target is a
 * full-width row, or too short to split, top and bottom insert the mover as a
 * new full-width row above or below it instead. Null when the drop is not
 * possible without breaking a minimum size.
 */
export function movePanel(
  layout: readonly GridItem[],
  id: PanelId,
  targetId: PanelId,
  zone: DropZone,
): GridLayout | null {
  if (id === targetId) return null;
  const a = layout.find((it) => it.i === id);
  if (!a || !layout.some((it) => it.i === targetId)) return null;
  if (zone === "center") return swapPanels(layout, id, targetId);

  const out = removePanel(layout, id);
  const t = out.find((it) => it.i === targetId);
  if (!t) return null;
  const ma = PANEL_MIN[id];
  const mt = PANEL_MIN[targetId];

  if (zone === "left" || zone === "right") {
    if (t.w < ma.w + mt.w || t.h < ma.h) return null;
    const w = clamp(a.w, ma.w, t.w - mt.w);
    const x = zone === "left" ? t.x : t.x + t.w - w;
    if (zone === "left") t.x += w;
    t.w -= w;
    return [...out, { i: id, x, y: t.y, w, h: t.h }];
  }

  const insertRow = t.w === GRID_COLS || t.h < ma.h + mt.h;
  if (insertRow) {
    const line = zone === "top" ? t.y : t.y + t.h;
    if (!lineIsClean(out, line)) return null;
    const h = clamp(a.h, ma.h, GRID_MAX_ROWS);
    for (const it of out) if (it.y >= line) it.y += h;
    return [...out, { i: id, x: 0, y: line, w: GRID_COLS, h }];
  }
  if (t.w < ma.w) return null;
  const h = clamp(a.h, ma.h, t.h - mt.h);
  const y = zone === "top" ? t.y : t.y + t.h - h;
  if (zone === "top") t.y += h;
  t.h -= h;
  return [...out, { i: id, x: t.x, y, w: t.w, h }];
}

/**
 * Collect the panels on both sides of a straight edge, starting from `seed`:
 * `near` holds panels whose far side is on the edge, `far` those whose near
 * side is. A panel joins when it touches the edge alongside a panel already on
 * the other side, so the result is the whole run of the edge that has to move
 * together for the layout to stay a tiling.
 */
function edgeRun(
  layout: readonly GridItem[],
  seed: GridItem,
  axis: "x" | "y",
): { near: Set<GridItem>; far: Set<GridItem> } {
  const at = axis === "x" ? seed.x + seed.w : seed.y + seed.h;
  const start = (it: GridItem) => (axis === "x" ? it.x : it.y);
  const end = (it: GridItem) => (axis === "x" ? it.x + it.w : it.y + it.h);
  // The span along the edge, which neighbours must share to be adjacent.
  const alongOverlap = (p: GridItem, q: GridItem) =>
    axis === "x" ? spansOverlap(p.y, p.y + p.h, q.y, q.y + q.h) : spansOverlap(p.x, p.x + p.w, q.x, q.x + q.w);

  const near = new Set<GridItem>([seed]);
  const far = new Set<GridItem>();
  let grew = true;
  while (grew) {
    grew = false;
    for (const it of layout) {
      if (!far.has(it) && start(it) === at && [...near].some((n) => alongOverlap(it, n))) {
        far.add(it);
        grew = true;
      }
      if (!near.has(it) && end(it) === at && [...far].some((f) => alongOverlap(it, f))) {
        near.add(it);
        grew = true;
      }
    }
  }
  return { near, far };
}

/**
 * Drag one of a panel's edges by `delta` cells, clamped so no panel drops
 * below its minimum.
 *
 * Right edge: the edge it shares with its neighbours moves; panels on the left
 * of it widen, panels on the right narrow. The right edge of the grid does not
 * move. Bottom edge: when the edge is a row boundary across the whole grid,
 * that row grows or shrinks and everything below moves with it; inside a
 * column, the edge between the panels above and below moves instead.
 */
export function resizePanel(
  layout: readonly GridItem[],
  id: PanelId,
  edge: "right" | "bottom",
  delta: number,
): GridLayout {
  const out = clone(layout);
  const a = out.find((it) => it.i === id);
  if (!a || delta === 0) return out;

  if (edge === "right") {
    if (a.x + a.w >= GRID_COLS) return out;
    const { near, far } = edgeRun(out, a, "x");
    if (far.size === 0) return out;
    const grow = Math.min(...[...far].map((it) => it.w - PANEL_MIN[it.i].w));
    const shrink = Math.min(...[...near].map((it) => it.w - PANEL_MIN[it.i].w));
    const d = clamp(delta, -shrink, grow);
    for (const it of near) it.w += d;
    for (const it of far) {
      it.x += d;
      it.w -= d;
    }
    return out;
  }

  const line = a.y + a.h;
  if (lineIsClean(out, line)) {
    const ending = out.filter((it) => it.y + it.h === line);
    const shrink = Math.min(...ending.map((it) => it.h - PANEL_MIN[it.i].h));
    const grow = Math.min(...ending.map((it) => GRID_MAX_ROWS - it.h));
    const d = clamp(delta, -shrink, grow);
    for (const it of out) {
      if (it.y + it.h === line) it.h += d;
      else if (it.y >= line) it.y += d;
    }
    return out;
  }

  const { near, far } = edgeRun(out, a, "y");
  if (far.size === 0) return out;
  const grow = Math.min(...[...far].map((it) => it.h - PANEL_MIN[it.i].h));
  const shrink = Math.min(...[...near].map((it) => it.h - PANEL_MIN[it.i].h));
  const d = clamp(delta, -shrink, grow);
  for (const it of near) it.h += d;
  for (const it of far) {
    it.y += d;
    it.h -= d;
  }
  return out;
}

/** True when the right edge of a panel can be dragged (it is not the grid's edge). */
export const canResizeRight = (item: GridItem) => item.x + item.w < GRID_COLS;

/**
 * The panel across one of a panel's edges, for keyboard moves: the one
 * covering the cell just past the middle of that edge.
 */
export function neighbour(
  layout: readonly GridItem[],
  id: PanelId,
  direction: "left" | "right" | "up" | "down",
): PanelId | null {
  const a = layout.find((it) => it.i === id);
  if (!a) return null;
  const midX = a.x + Math.floor((a.w - 1) / 2);
  const midY = a.y + Math.floor((a.h - 1) / 2);
  const cell =
    direction === "left"
      ? [a.x - 1, midY]
      : direction === "right"
        ? [a.x + a.w, midY]
        : direction === "up"
          ? [midX, a.y - 1]
          : [midX, a.y + a.h];
  return itemAt(layout, cell[0], cell[1])?.i ?? null;
}

/** Structural equality, to skip no-op writes and re-renders while dragging. */
export const sameLayout = (a: readonly GridItem[], b: readonly GridItem[]) =>
  a.length === b.length &&
  a.every((it) => {
    const o = b.find((x) => x.i === it.i);
    return !!o && o.x === it.x && o.y === it.y && o.w === it.w && o.h === it.h;
  });

/** A one-line description of where a panel sits, for screen-reader announcements. */
export const describePlacement = (item: GridItem) =>
  `column ${item.x + 1}, row ${item.y + 1}, ${item.w} of ${GRID_COLS} columns wide, ${item.h} rows tall`;
