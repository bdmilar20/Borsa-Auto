import { describe, expect, it } from "vitest";
import { PANEL_IDS, resolveOrder, toggleHidden, visiblePanels } from "@/lib/dashboardLayout";

describe("resolveOrder", () => {
  it("returns the default order when nothing is stored", () => {
    expect(resolveOrder([])).toEqual([...PANEL_IDS]);
    expect(resolveOrder(undefined)).toEqual([...PANEL_IDS]);
  });

  it("keeps the stored order, drops unknown ids and appends missing panels", () => {
    const order = resolveOrder(["screener", "gone", "index", "screener"]);
    expect(order.slice(0, 2)).toEqual(["screener", "index"]);
    expect(order).toHaveLength(PANEL_IDS.length);
    expect(new Set(order).size).toBe(PANEL_IDS.length);
  });
});

describe("visiblePanels", () => {
  it("omits hidden panels but never the locked index", () => {
    const shown = visiblePanels([], ["heatmap", "index"]);
    expect(shown).not.toContain("heatmap");
    expect(shown).toContain("index");
  });
});

describe("toggleHidden", () => {
  it("adds and removes", () => {
    expect(toggleHidden([], "heatmap")).toEqual(["heatmap"]);
    expect(toggleHidden(["heatmap"], "heatmap")).toEqual([]);
  });

  it("refuses to hide the locked panel", () => {
    expect(toggleHidden([], "index")).toEqual([]);
  });
});
