/**
 * The index of the point the pointer is over, from a Recharts mouse handler.
 *
 * Recharts 3 types `activeTooltipIndex` as `number | TooltipIndex | undefined`,
 * where `TooltipIndex = string | null` — and at runtime it hands back a *string*
 * where v2 gave a number. A `typeof x === "number"` guard therefore compiles,
 * type-checks, and silently discards every hover. Coerce in one place so no
 * call site has to know that.
 */
export const hoveredIndex = (state?: {
  activeTooltipIndex?: number | string | null;
}): number | null => {
  const raw = state?.activeTooltipIndex;
  if (raw === null || raw === undefined) return null;
  const index = typeof raw === "number" ? raw : Number(raw);
  return Number.isInteger(index) && index >= 0 ? index : null;
};
