import { describe, expect, it } from "vitest";
import { niceTicks } from "./niceTicks";

describe("niceTicks", () => {
  it("brackets the data with round values", () => {
    const t = niceTicks(61_300, 89_500);
    expect(t[0]).toBeLessThanOrEqual(61_300);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(89_500);
    expect(t.length).toBeGreaterThanOrEqual(4);
    expect(t.length).toBeLessThanOrEqual(7);
  });

  it("includes zero when the data spans it", () => {
    expect(niceTicks(-12, 48)).toContain(0);
  });

  it("widens a flat series", () => {
    const t = niceTicks(100, 100);
    expect(t.length).toBeGreaterThan(1);
    expect(t[0]).toBeLessThan(100);
  });
});
