/**
 * Reading index levels from the views.
 *
 * PostgREST returns `numeric` as a string, and the generated types allow a null
 * level. `Number(null)` and `Number("")` are 0, which is finite, so a bare
 * `Number(r.level)` would plot a missing month as a crash to zero and every
 * change measured across it as about -100%.
 *
 * A month with no level is treated the way the method treats a month it cannot
 * compute (ADR 0003, step 5; ADR 0002: gaps carry forward, nothing is
 * interpolated): the previous level carries forward and the month is marked
 * unpublished. The month stays in the series, because `levels` is read by
 * position (`windowOf`, `changeOver`), so dropping it would shift every window
 * by a month. Leading months with nothing to carry are left out.
 */

/** A level as a number, or null when the value is missing, blank or not numeric. */
export function parseLevel(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Fill null levels with the previous month's, marking those months unpublished.
 * `points` must already be in month order.
 */
export function carryLevelsForward<T extends { level: number | null; published: boolean }>(
  points: T[],
): (T & { level: number })[] {
  const out: (T & { level: number })[] = [];
  let previous: number | null = null;
  for (const p of points) {
    if (p.level !== null) {
      previous = p.level;
      out.push(p as T & { level: number });
    } else if (previous !== null) {
      out.push({ ...p, level: previous, published: false });
    }
  }
  return out;
}
