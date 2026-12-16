
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const STEPS = [1, 2, 3, 6, 12, 24, 60, 120];

export const MONTHLY_MAX_MONTHS = 8;
export const QUARTERLY_MAX_MONTHS = 36;

export const isoToMs = (iso: string): number => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
};

export const msToIsoMonth = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
};

export const monthLabelToIso = (label: string): string => {
  const [mon, year] = label.split(" ");
  const month = MONTHS.indexOf(mon);
  if (month === -1 || !year) throw new Error(`Unrecognised month label: ${label}`);
  return `${year}-${String(month + 1).padStart(2, "0")}-01`;
};

export const monthSpan = (fromMs: number, toMs: number): number => {
  const a = new Date(fromMs);
  const b = new Date(toMs);
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
};

const DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

const utcDay = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const formatDay = (iso: string | null | undefined): string => {
  const d = utcDay(iso);
  return d ? DAY.format(d) : "—";
};

export const formatMonthOf = (iso: string | null | undefined): string => {
  const d = utcDay(iso);
  return d ? MONTH.format(d) : "—";
};

export const formatMonthYear = (ms: number): string => {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ’${String(d.getUTCFullYear()).slice(2)}`;
};

export const formatMonthLong = (ms: number): string => {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

export const formatTick = (ms: number, stepMonths: number): string =>
  stepMonths >= 12 ? String(new Date(ms).getUTCFullYear()) : formatMonthYear(ms);

export interface TimeTicks {
  ticks: number[];
  step: number;
}

const ticksFor = (minMs: number, maxMs: number, step: number): number[] => {
  const start = new Date(minMs);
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
  while (ticks.length < minTicks && at > 0) {
    const finer = ticksFor(minMs, maxMs, STEPS[at - 1]);
    if (finer.length > maxTicks) break;
    at -= 1;
    ticks = finer;
  }
  return { ticks, step: STEPS[at] };
}

export const tickAnchor = (
  x: number,
  left: number,
  right: number,
  half = 24,
): "start" | "middle" | "end" => (x - left < half ? "start" : right - x < half ? "end" : "middle");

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
