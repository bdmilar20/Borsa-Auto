
export function parseLevel(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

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
