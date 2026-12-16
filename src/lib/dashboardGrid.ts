
import { PANEL_IDS, type PanelId } from "@/lib/dashboardLayout";

export const GRID_COLS = 12;
export const GRID_ROW = 16;
export const GRID_GAP = 12;
export const GRID_MAX_ROWS = 60;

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

export const PANEL_MIN: Record<PanelId, { w: number; h: number }> = {
  index: { w: 5, h: 16 },
  watchlist: { w: 3, h: 8 },
  movers: { w: 4, h: 8 },
  indexes: { w: 3, h: 10 },
  heatmap: { w: 4, h: 12 },
  screener: { w: 5, h: 12 },
};

export const rowsToPx = (h: number) => h * GRID_ROW + (h - 1) * GRID_GAP;

export const DEFAULT_GRIDS: Record<GridBreakpoint, GridLayout> = {
  lg: [
    { i: "index", x: 0, y: 0, w: 8, h: 22 },
    { i: "watchlist", x: 8, y: 0, w: 4, h: 22 },
    { i: "movers", x: 0, y: 22, w: 8, h: 13 },
    { i: "indexes", x: 8, y: 22, w: 4, h: 35 },
    { i: "heatmap", x: 0, y: 35, w: 8, h: 22 },
    { i: "screener", x: 0, y: 57, w: 12, h: 28 },
  ],
  xl: [
    { i: "index", x: 0, y: 0, w: 6, h: 29 },
    { i: "watchlist", x: 6, y: 0, w: 3, h: 29 },
    { i: "indexes", x: 9, y: 0, w: 3, h: 29 },
    { i: "movers", x: 0, y: 29, w: 6, h: 22 },
    { i: "heatmap", x: 6, y: 29, w: 6, h: 22 },
    { i: "screener", x: 0, y: 51, w: 12, h: 28 },
  ],
};


const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const clone = (layout: readonly GridItem[]): GridLayout => layout.map((it) => ({ ...it }));
const byPosition = (a: GridItem, b: GridItem) => a.y - b.y || a.x - b.x;
const spansOverlap = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1;

export const overlaps = (a: GridItem, b: GridItem) =>
  spansOverlap(a.x, a.x + a.w, b.x, b.x + b.w) && spansOverlap(a.y, a.y + a.h, b.y, b.y + b.h);

export const layoutBottom = (layout: readonly GridItem[]) =>
  layout.reduce((max, it) => Math.max(max, it.y + it.h), 0);

export const readingOrder = (layout: readonly GridItem[]): PanelId[] =>
  [...layout].sort(byPosition).map((it) => it.i);

const covers = (it: GridItem, x: number, y: number) => x >= it.x && x < it.x + it.w && y >= it.y && y < it.y + it.h;

export const itemAt = (layout: readonly GridItem[], x: number, y: number) =>
  layout.find((it) => covers(it, x, y));

const lineIsClean = (layout: readonly GridItem[], y: number) => !layout.some((it) => it.y < y && y < it.y + it.h);

const columnFree = (layout: readonly GridItem[], x: number, y: number, h: number) =>
  !layout.some((it) => x >= it.x && x < it.x + it.w && spansOverlap(y, y + h, it.y, it.y + it.h));

const rowFree = (layout: readonly GridItem[], y: number, x: number, w: number) =>
  !layout.some((it) => y >= it.y && y < it.y + it.h && spansOverlap(x, x + w, it.x, it.x + it.w));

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


const isPanelId = (v: unknown): v is PanelId => typeof v === "string" && (PANEL_IDS as readonly string[]).includes(v);
const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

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

const defaultHeight = (id: PanelId) =>
  DEFAULT_GRIDS.lg.find((it) => it.i === id)?.h ?? PANEL_MIN[id].h;

export function appendPanel(layout: readonly GridItem[], id: PanelId): GridLayout {
  if (layout.some((it) => it.i === id)) return clone(layout);
  return [...clone(layout), { i: id, x: 0, y: layoutBottom(layout), w: GRID_COLS, h: defaultHeight(id) }];
}

export function sanitizeGrid(raw: unknown, visible: readonly PanelId[], fallback: readonly GridItem[]): GridLayout {
  const want = new Set(visible);
  const parsed = parseItems(raw);
  let layout = parsed.length > 0 ? parsed : clone(fallback);
  layout = repair(layout);
  for (const it of [...layout]) if (!want.has(it.i)) layout = removePanel(layout, it.i);
  for (const id of visible) layout = appendPanel(layout, id);
  return isTiling(layout) ? layout : repair(layout);
}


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

export type DropZone = "center" | "left" | "right" | "top" | "bottom";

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

function edgeRun(
  layout: readonly GridItem[],
  seed: GridItem,
  axis: "x" | "y",
): { near: Set<GridItem>; far: Set<GridItem> } {
  const at = axis === "x" ? seed.x + seed.w : seed.y + seed.h;
  const start = (it: GridItem) => (axis === "x" ? it.x : it.y);
  const end = (it: GridItem) => (axis === "x" ? it.x + it.w : it.y + it.h);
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

export const canResizeRight = (item: GridItem) => item.x + item.w < GRID_COLS;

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

export const sameLayout = (a: readonly GridItem[], b: readonly GridItem[]) =>
  a.length === b.length &&
  a.every((it) => {
    const o = b.find((x) => x.i === it.i);
    return !!o && o.x === it.x && o.y === it.y && o.w === it.w && o.h === it.h;
  });

export const describePlacement = (item: GridItem) =>
  `column ${item.x + 1}, row ${item.y + 1}, ${item.w} of ${GRID_COLS} columns wide, ${item.h} rows tall`;
