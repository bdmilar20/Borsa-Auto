/**
 * Tick generation for the stock chart's time axis.
 *
 * The x axis is numeric (epoch ms), so Recharts will not pick sensible dates on
 * its own. Ticks land on calendar boundaries, and the step follows the visible
 * span: monthly under ~8 months, quarterly under ~3 years, yearly beyond. If
 * that gives more than `maxTicks` labels the step coarsens (or, if too few,
 * refines) so a chart carries roughly 4 to 8 labels.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Steps, in months, a tick generator may use. */
const STEPS = [1, 2, 3, 6, 12, 24, 60, 120];

export const MONTHLY_MAX_MONTHS = 8;
export const QUARTERLY_MAX_MONTHS = 36;

/** `2024-03-01` (or any ISO date) to epoch ms at UTC midnight. */
export const isoToMs = (iso: string): number => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
};

/** Epoch ms to the ISO month start, `yyyy-mm-01`. */
export const msToIsoMonth = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
};

/** `Mon YYYY` (as `MarketModel.monthLabels` carries) to the ISO month start. */
export const monthLabelToIso = (label: string): string => {
  const [mon, year] = label.split(" ");
  const month = MONTHS.indexOf(mon);
  if (month === -1 || !year) throw new Error(`Unrecognised month label: ${label}`);
  return `${year}-${String(month + 1).padStart(2, "0")}-01`;
};

/** Whole months between two instants, ignoring the day of month. */
export const monthSpan = (fromMs: number, toMs: number): number => {
  const a = new Date(fromMs);
  const b = new Date(toMs);
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
};

const DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

/** Parse the date part of an ISO date or timestamp as a UTC calendar day. */
const utcDay = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** `Mar 4, 2024` from an ISO date; "—" when there is none. Sale dates are calendar days, so no time zone shifts them. */
export const formatDay = (iso: string | null | undefined): string => {
  const d = utcDay(iso);
  return d ? DAY.format(d) : "—";
};

/** `Mar 2024` from an ISO date; "—" when there is none. */
export const formatMonthOf = (iso: string | null | undefined): string => {
  const d = utcDay(iso);
  return d ? MONTH.format(d) : "—";
};

/** `Mar ’24`: the compact date used on the axis, pills and measure readout. */
export const formatMonthYear = (ms: number): string => {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ’${String(d.getUTCFullYear()).slice(2)}`;
};

/** `Mar 2024`: the long form used in the header readout. */
export const formatMonthLong = (ms: number): string => {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

/** Axis label for a tick: whole years once the step reaches a year. */
export const formatTick = (ms: number, stepMonths: number): string =>
  stepMonths >= 12 ? String(new Date(ms).getUTCFullYear()) : formatMonthYear(ms);

export interface TimeTicks {
  ticks: number[];
  /** Months between ticks; decides the label format. */
  step: number;
}

const ticksFor = (minMs: number, maxMs: number, step: number): number[] => {
  const start = new Date(minMs);
  // Month index counted from year 0 so steps of 2, 3, 6, 12... all align to
  // calendar boundaries (Jan/Apr/Jul/Oct for 3, January for 12).
  let index = start.getUTCFullYear() * 12 + start.getUTCMonth();
  if (Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1) < minMs) index += 1;
  index = Math.ceil(index / step) * step;
  const out: number[] = [];
  for (; ; index += step) {
    const ms = Date.UTC(Math.floor(index / 12), index % 12, 1);
    if (ms > maxMs) break;
    out.push(ms);
  }
  return out;
};

export interface TimeTickOptions {
  minTicks?: number;
  maxTicks?: number;
}

/** Ticks covering `[minMs, maxMs]`, on calendar boundaries. */
export function timeTicks(
  minMs: number,
  maxMs: number,
  { minTicks = 4, maxTicks = 8 }: TimeTickOptions = {},
): TimeTicks {
  const span = monthSpan(minMs, maxMs);
  let at = span <= MONTHLY_MAX_MONTHS ? 0 : span <= QUARTERLY_MAX_MONTHS ? 2 : 4;
  let ticks = ticksFor(minMs, maxMs, STEPS[at]);

  while (ticks.length > maxTicks && at < STEPS.length - 1) {
    at += 1;
    ticks = ticksFor(minMs, maxMs, STEPS[at]);
  }
  // Refine only while it stays inside the cap: 9 months of quarterly ticks is
  // three labels, two-month ticks make it five.
  while (ticks.length < minTicks && at > 0) {
    const finer = ticksFor(minMs, maxMs, STEPS[at - 1]);
    if (finer.length > maxTicks) break;
    at -= 1;
    ticks = finer;
  }
  return { ticks, step: STEPS[at] };
}

/**
 * Text anchor for an x-axis label so it stays inside `[left, right]`: a tick
 * within `half` px of the left edge is left-aligned, of the right edge
 * right-aligned, anything else centred.
 */
export const tickAnchor = (
  x: number,
  left: number,
  right: number,
  half = 24,
): "start" | "middle" | "end" => (x - left < half ? "start" : right - x < half ? "end" : "middle");

/**
 * Whether an x-axis label, once anchored by `tickAnchor`, would overlap its
 * neighbour's centred label. Only edge labels shift, so only they can collide:
 * a left-aligned label grows rightward into the next tick's label, and a
 * right-aligned one leftward into the previous. A colliding edge label is
 * dropped; the axis still reads from the ticks either side of it.
 */
export const tickCollides = (
  x: number,
  anchor: "start" | "middle" | "end",
  neighbour: number | undefined,
  half = 24,
  gap = 4,
): boolean => {
  if (neighbour == null || anchor === "middle") return false;
  return anchor === "start"
    ? x + 2 * half + gap > neighbour - half
    : x - 2 * half - gap < neighbour + half;
};
