import { describe, expect, it } from "vitest";
import { PANEL_IDS, type PanelId } from "@/lib/dashboardLayout";
import {
  DEFAULT_GRIDS,
  GRID_COLS,
  PANEL_MIN,
  compact,
  dropZoneAt,
  fillGaps,
  isTiling,
  movePanel,
  neighbour,
  readingOrder,
  removePanel,
  resizePanel,
  sameLayout,
  sanitizeGrid,
  swapPanels,
  type DropZone,
  type GridItem,
  type GridLayout,
} from "@/lib/dashboardGrid";

const ALL = [...PANEL_IDS];
const ZONES: DropZone[] = ["center", "left", "right", "top", "bottom"];
const get = (layout: GridLayout, id: PanelId) => layout.find((it) => it.i === id) as GridItem;
const respectsMinimums = (layout: GridLayout) =>
  layout.every((it) => it.w >= PANEL_MIN[it.i].w && it.h >= PANEL_MIN[it.i].h);
const ids = (layout: GridLayout) => layout.map((it) => it.i).sort();

describe("defaults", () => {
  for (const [bp, layout] of Object.entries(DEFAULT_GRIDS)) {
    it(`${bp} is a tiling of every panel at or above its minimum`, () => {
      expect(isTiling(layout)).toBe(true);
      expect(ids(layout)).toEqual([...ALL].sort());
      expect(respectsMinimums(layout)).toBe(true);
    });
  }
});

describe("isTiling", () => {
  it("rejects overlaps, holes and out-of-bounds panels", () => {
    expect(isTiling([{ i: "index", x: 0, y: 0, w: 12, h: 2 }])).toBe(true);
    expect(
      isTiling([
        { i: "index", x: 0, y: 0, w: 8, h: 2 },
        { i: "watchlist", x: 6, y: 0, w: 6, h: 2 },
      ]),
    ).toBe(false);
    expect(isTiling([{ i: "index", x: 0, y: 0, w: 8, h: 2 }])).toBe(false);
    expect(isTiling([{ i: "index", x: 4, y: 0, w: 12, h: 2 }])).toBe(false);
  });
});

describe("compact and fillGaps", () => {
  it("floats panels up and grows them into holes", () => {
    const messy: GridLayout = [
      { i: "index", x: 0, y: 5, w: 8, h: 20 },
      { i: "watchlist", x: 8, y: 0, w: 4, h: 10 },
    ];
    const out = fillGaps(compact(messy));
    expect(isTiling(out)).toBe(true);
    expect(get(out, "index").y).toBe(0);
    expect(get(out, "watchlist").h).toBe(20);
  });
});

describe("sanitizeGrid", () => {
  it("uses the default when nothing usable is stored", () => {
    for (const raw of [undefined, null, "nope", 42, {}, [], [{ i: "bogus", x: 0, y: 0, w: 1, h: 1 }]]) {
      expect(sameLayout(sanitizeGrid(raw, ALL, DEFAULT_GRIDS.lg), DEFAULT_GRIDS.lg)).toBe(true);
    }
  });

  it("keeps a valid stored layout exactly", () => {
    const stored = swapPanels(DEFAULT_GRIDS.lg, "movers", "indexes") as GridLayout;
    expect(sameLayout(sanitizeGrid(stored, ALL, DEFAULT_GRIDS.lg), stored)).toBe(true);
  });

  it("repairs junk: duplicates, overlaps, fractions, out of range, under minimum", () => {
    const raw = [
      { i: "index", x: 0.4, y: -3, w: 2, h: 3 },
      { i: "index", x: 6, y: 0, w: 6, h: 20 },
      { i: "watchlist", x: 30, y: 0, w: 4, h: 20 },
      { i: "movers", x: 0, y: 0, w: 99, h: 1000 },
      { i: "heatmap", x: "0", y: 0, w: 4, h: 20 },
    ];
    const out = sanitizeGrid(raw, ALL, DEFAULT_GRIDS.lg);
    expect(isTiling(out)).toBe(true);
    expect(ids(out)).toEqual([...ALL].sort());
    expect(respectsMinimums(out)).toBe(true);
  });

  it("drops hidden panels, giving their space to a neighbour", () => {
    const visible = ALL.filter((id) => id !== "watchlist");
    const out = sanitizeGrid(undefined, visible, DEFAULT_GRIDS.lg);
    expect(isTiling(out)).toBe(true);
    expect(ids(out)).toEqual([...visible].sort());
    expect(get(out, "index").w).toBe(GRID_COLS);
  });

  it("appends a visible panel the stored layout lacks as a full-width row", () => {
    const stored = removePanel(DEFAULT_GRIDS.lg, "heatmap");
    const out = sanitizeGrid(stored, ALL, DEFAULT_GRIDS.lg);
    expect(isTiling(out)).toBe(true);
    expect(readingOrder(out).slice(-1)[0]).toBe("heatmap");
    expect(get(out, "heatmap")).toMatchObject({ x: 0, w: GRID_COLS });
  });
});

describe("removePanel", () => {
  for (const [bp, layout] of Object.entries(DEFAULT_GRIDS)) {
    it(`leaves a tiling whichever panel leaves the ${bp} default`, () => {
      for (const id of ALL) {
        const out = removePanel(layout, id);
        expect(isTiling(out), id).toBe(true);
        expect(out).toHaveLength(ALL.length - 1);
      }
    });
  }

  it("closes up a full-width row", () => {
    const out = removePanel(DEFAULT_GRIDS.lg, "screener");
    expect(out).toHaveLength(ALL.length - 1);
    expect(isTiling(out)).toBe(true);
    const xl = removePanel(DEFAULT_GRIDS.xl, "screener");
    expect(xl.every((it) => it.y + it.h <= get(DEFAULT_GRIDS.xl, "screener").y)).toBe(true);
  });

  it("gives a stacked panel's space to the one above it", () => {
    const out = removePanel(DEFAULT_GRIDS.lg, "heatmap");
    expect(get(out, "movers").h).toBe(get(DEFAULT_GRIDS.lg, "movers").h + get(DEFAULT_GRIDS.lg, "heatmap").h);
  });
});

describe("swapPanels", () => {
  it("swaps neighbours in a row and keeps their widths", () => {
    const out = swapPanels(DEFAULT_GRIDS.lg, "index", "watchlist") as GridLayout;
    expect(get(out, "watchlist")).toMatchObject({ x: 0, w: 4 });
    expect(get(out, "index")).toMatchObject({ x: 4, w: 8 });
    expect(isTiling(out)).toBe(true);
  });

  it("trades rectangles otherwise, refusing when a minimum would break", () => {
    const out = swapPanels(DEFAULT_GRIDS.lg, "heatmap", "screener") as GridLayout;
    expect(get(out, "heatmap")).toMatchObject({ ...get(DEFAULT_GRIDS.lg, "screener"), i: "heatmap" });
    // The index (min 5 columns) cannot take a 3-column slot.
    const narrow: GridLayout = [
      { i: "index", x: 0, y: 0, w: 9, h: 20 },
      { i: "watchlist", x: 9, y: 0, w: 3, h: 20 },
      { i: "movers", x: 0, y: 20, w: 12, h: 10 },
    ];
    expect(swapPanels(narrow, "index", "movers")).toBeNull();
  });
});

describe("movePanel", () => {
  for (const [bp, layout] of Object.entries(DEFAULT_GRIDS)) {
    it(`every drop on the ${bp} default is refused or yields a tiling of the same panels`, () => {
      for (const a of ALL)
        for (const b of ALL)
          for (const zone of ZONES) {
            const out = movePanel(layout, a, b, zone);
            if (out === null) continue;
            const label = `${a} → ${b} (${zone})`;
            expect(isTiling(out), label).toBe(true);
            expect(ids(out), label).toEqual([...ALL].sort());
            expect(respectsMinimums(out), label).toBe(true);
          }
    });
  }

  it("dropping the watchlist on the index's left edge puts it on the left at its own width", () => {
    const out = movePanel(DEFAULT_GRIDS.lg, "watchlist", "index", "left") as GridLayout;
    expect(get(out, "watchlist")).toMatchObject({ x: 0, y: 0, w: 4 });
    expect(get(out, "index")).toMatchObject({ x: 4, y: 0, w: 8 });
  });

  it("dropping on the top edge of a full-width row inserts a full-width row", () => {
    const out = movePanel(DEFAULT_GRIDS.lg, "movers", "screener", "top") as GridLayout;
    expect(get(out, "movers")).toMatchObject({ x: 0, w: GRID_COLS });
    expect(get(out, "screener").y).toBe(get(out, "movers").y + get(out, "movers").h);
    expect(isTiling(out)).toBe(true);
  });

  it("refuses dropping a panel on itself", () => {
    expect(movePanel(DEFAULT_GRIDS.lg, "index", "index", "left")).toBeNull();
  });
});

describe("resizePanel", () => {
  it("moves the shared edge between neighbours", () => {
    const out = resizePanel(DEFAULT_GRIDS.lg, "index", "right", -2);
    expect(get(out, "index").w).toBe(6);
    expect(get(out, "watchlist")).toMatchObject({ x: 6, w: 6 });
    expect(isTiling(out)).toBe(true);
  });

  it("clamps at the neighbour's minimum", () => {
    const out = resizePanel(DEFAULT_GRIDS.lg, "index", "right", 10);
    expect(get(out, "watchlist").w).toBe(PANEL_MIN.watchlist.w);
    expect(isTiling(out)).toBe(true);
  });

  it("does nothing at the grid's right edge", () => {
    expect(resizePanel(DEFAULT_GRIDS.lg, "watchlist", "right", -2)).toEqual(DEFAULT_GRIDS.lg);
  });

  it("grows a full-width row boundary and pushes everything below it down", () => {
    const before = DEFAULT_GRIDS.lg;
    const out = resizePanel(before, "index", "bottom", 4);
    expect(get(out, "index").h).toBe(get(before, "index").h + 4);
    expect(get(out, "watchlist").h).toBe(get(before, "watchlist").h + 4);
    expect(get(out, "screener").y).toBe(get(before, "screener").y + 4);
    expect(isTiling(out)).toBe(true);
  });

  it("moves the edge between stacked panels inside a column", () => {
    const stacked: GridLayout = [
      { i: "index", x: 0, y: 0, w: 8, h: 24 },
      { i: "watchlist", x: 8, y: 0, w: 4, h: 12 },
      { i: "indexes", x: 8, y: 12, w: 4, h: 12 },
    ];
    const out = resizePanel(stacked, "watchlist", "bottom", 2);
    expect(get(out, "watchlist").h).toBe(14);
    expect(get(out, "indexes")).toMatchObject({ y: 14, h: 10 });
    expect(get(out, "index").h).toBe(24);
    expect(isTiling(out)).toBe(true);
  });

  it("keeps a tiling through any sequence of resizes", () => {
    let layout = DEFAULT_GRIDS.xl;
    const deltas = [3, -5, 7, -2, 11, -9, 1];
    for (const id of ALL)
      for (const d of deltas)
        for (const edge of ["right", "bottom"] as const) {
          layout = resizePanel(layout, id, edge, d);
          expect(isTiling(layout), `${id} ${edge} ${d}`).toBe(true);
          expect(respectsMinimums(layout)).toBe(true);
        }
  });
});

describe("dropZoneAt", () => {
  it("splits on the outer quarter and swaps in the middle", () => {
    expect(dropZoneAt(0.5, 0.5)).toBe("center");
    expect(dropZoneAt(0.1, 0.5)).toBe("left");
    expect(dropZoneAt(0.9, 0.5)).toBe("right");
    expect(dropZoneAt(0.5, 0.05)).toBe("top");
    expect(dropZoneAt(0.5, 0.95)).toBe("bottom");
  });
});

describe("neighbour", () => {
  it("finds the panel across an edge, or none at the grid's edge", () => {
    expect(neighbour(DEFAULT_GRIDS.lg, "index", "right")).toBe("watchlist");
    expect(neighbour(DEFAULT_GRIDS.lg, "index", "down")).toBe("movers");
    expect(neighbour(DEFAULT_GRIDS.lg, "index", "left")).toBeNull();
    expect(neighbour(DEFAULT_GRIDS.lg, "index", "up")).toBeNull();
  });
});
