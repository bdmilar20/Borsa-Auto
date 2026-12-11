import { describe, expect, it } from "vitest";
import {
  formatMonthLong,
  formatMonthYear,
  formatTick,
  isoToMs,
  monthLabelToIso,
  monthSpan,
  msToIsoMonth,
  tickAnchor,
  tickCollides,
  timeTicks,
} from "./timeAxis";

const ms = (iso: string) => isoToMs(iso);

describe("date helpers", () => {
  it("round-trips ISO months", () => {
    expect(msToIsoMonth(ms("2024-03-01"))).toBe("2024-03-01");
    expect(msToIsoMonth(ms("2024-03-17"))).toBe("2024-03-01");
  });

  it("converts BaT month labels", () => {
    expect(monthLabelToIso("Mar 2024")).toBe("2024-03-01");
    expect(monthLabelToIso("Dec 2019")).toBe("2019-12-01");
    expect(() => monthLabelToIso("nonsense")).toThrow();
  });

  it("formats compact and long dates", () => {
    expect(formatMonthYear(ms("2024-03-01"))).toBe("Mar ’24");
    expect(formatMonthLong(ms("2024-03-01"))).toBe("Mar 2024");
  });

  it("counts whole months", () => {
    expect(monthSpan(ms("2024-01-01"), ms("2025-01-01"))).toBe(12);
  });
});

describe("timeTicks", () => {
  const range = (from: string, to: string) => timeTicks(ms(from), ms(to));

  it("uses monthly ticks for a short span", () => {
    const { ticks, step } = range("2024-01-01", "2024-06-01");
    expect(step).toBe(1);
    expect(ticks).toHaveLength(6);
    expect(formatTick(ticks[0], step)).toBe("Jan ’24");
  });

  it("uses quarterly ticks for a year", () => {
    const { ticks, step } = range("2024-01-01", "2025-01-01");
    expect(step).toBe(3);
    expect(ticks.map((t) => msToIsoMonth(t))).toEqual([
      "2024-01-01",
      "2024-04-01",
      "2024-07-01",
      "2024-10-01",
      "2025-01-01",
    ]);
  });

  it("uses yearly ticks beyond three years, labelled with the year", () => {
    const { ticks, step } = range("2020-01-01", "2026-12-01");
    expect(step).toBe(12);
    expect(formatTick(ticks[0], step)).toBe("2020");
    expect(ticks).toHaveLength(7);
  });

  it("stays within 3 to 8 ticks across common spans", () => {
    for (const start of ["2019-07-01", "2020-01-01", "2021-05-01"]) {
      const from = ms(start);
      const d = new Date(from);
      for (let months = 3; months <= 90; months++) {
        const to = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1);
        const { ticks } = timeTicks(from, to);
        expect(ticks.length, `${start} +${months}m`).toBeLessThanOrEqual(8);
        expect(ticks.length, `${start} +${months}m`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("keeps ticks inside the domain", () => {
    const { ticks } = range("2024-02-15", "2025-02-15");
    for (const t of ticks) {
      expect(t).toBeGreaterThanOrEqual(ms("2024-02-15"));
      expect(t).toBeLessThanOrEqual(ms("2025-02-15"));
    }
  });

  it("handles a two-point span", () => {
    const { ticks } = range("2026-11-01", "2026-12-01");
    expect(ticks).toEqual([ms("2026-11-01"), ms("2026-12-01")]);
  });

  it("coarsens decades to a handful of labels", () => {
    const { ticks, step } = range("2000-01-01", "2026-01-01");
    expect(ticks.length).toBeLessThanOrEqual(8);
    expect(step).toBeGreaterThan(12);
  });
});

describe("tickAnchor", () => {
  it("keeps edge labels inside the plot", () => {
    expect(tickAnchor(6, 6, 600)).toBe("start");
    expect(tickAnchor(20, 6, 600)).toBe("start");
    expect(tickAnchor(300, 6, 600)).toBe("middle");
    expect(tickAnchor(590, 6, 600)).toBe("end");
  });
});

describe("tickCollides", () => {
  it("drops an edge label only when it would run into its neighbour", () => {
    // Phone width: a left-aligned label at 65px runs to 113px; the next tick's
    // centred label starts at 122 - 24 = 98px.
    expect(tickCollides(65, "start", 122)).toBe(true);
    expect(tickCollides(65, "start", 200)).toBe(false);
    expect(tickCollides(590, "end", 540)).toBe(true);
    expect(tickCollides(590, "end", 450)).toBe(false);
    expect(tickCollides(300, "middle", 320)).toBe(false);
    expect(tickCollides(6, "start", undefined)).toBe(false);
  });
});
