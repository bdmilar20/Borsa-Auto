import { describe, expect, it } from "vitest";
import { squarify } from "@/lib/treemap";

const items = [
  { id: "a", value: 60 },
  { id: "b", value: 30 },
  { id: "c", value: 20 },
  { id: "d", value: 10 },
  { id: "e", value: 5 },
];

describe("squarify", () => {
  it("gives each tile an area proportional to its value and fills the box", () => {
    const rects = squarify(items, 500, 300);
    const total = items.reduce((s, i) => s + i.value, 0);
    let area = 0;
    for (const r of rects) {
      const share = (r.w * r.h) / (500 * 300);
      expect(share).toBeCloseTo(r.value / total, 6);
      area += r.w * r.h;
    }
    expect(area).toBeCloseTo(500 * 300, 4);
  });

  it("keeps every tile inside the box", () => {
    for (const r of squarify(items, 500, 300)) {
      expect(r.x).toBeGreaterThanOrEqual(-1e-6);
      expect(r.y).toBeGreaterThanOrEqual(-1e-6);
      expect(r.x + r.w).toBeLessThanOrEqual(500 + 1e-6);
      expect(r.y + r.h).toBeLessThanOrEqual(300 + 1e-6);
    }
  });

  it("returns nothing for empty input or a zero-sized box", () => {
    expect(squarify([], 100, 100)).toEqual([]);
    expect(squarify(items, 0, 100)).toEqual([]);
    expect(squarify([{ id: "z", value: 0 }], 100, 100)).toEqual([]);
  });
});
