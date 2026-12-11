// Runtime checks for the payloads ingest reads from BaT.
//
// BaT's feeds are undocumented and change without notice, so every item is
// checked against the fields ingest relies on before it is mapped to a row.
// The scheduled workflows run these scripts with no `npm install`, so this is
// a few plain guards rather than a schema library (see ADR 0013).

export type Check = (value: unknown) => boolean;

export const isNumber: Check = (v) => typeof v === "number" && Number.isFinite(v);
export const isString: Check = (v) => typeof v === "string";
export const isBoolean: Check = (v) => typeof v === "boolean";
export const nullable =
  (check: Check): Check =>
  (v) =>
    v == null || check(v);
export const either =
  (...checks: Check[]): Check =>
  (v) =>
    checks.some((check) => check(v));

/** One check per field of T, so the compiler flags a field added to T without one. */
export type Shape<T> = { [K in keyof T]-?: Check };

export function matches<T>(value: unknown, shape: Shape<T>): value is T {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return Object.entries<Check>(shape).every(([key, check]) => check(record[key]));
}

/**
 * Keeps the items that match `shape`. One malformed item is dropped and counted
 * rather than failing the run; a list where nothing matches means the feed has
 * changed shape, and that throws instead of quietly ingesting nothing.
 */
export function validItems<T>(items: unknown[], shape: Shape<T>, source: string): { valid: T[]; rejected: number } {
  const valid = items.filter((item): item is T => matches(item, shape));
  const rejected = items.length - valid.length;
  if (items.length > 0 && valid.length === 0) {
    const fields = Object.keys(shape).join(", ");
    throw new Error(`${source}: none of ${items.length} items has the expected fields (${fields}); the feed changed shape.`);
  }
  if (rejected > 0) console.warn(`${source}: dropped ${rejected} of ${items.length} items that did not match the expected fields.`);
  return { valid, rejected };
}
