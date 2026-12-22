export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) {
    const pad = Math.abs(min) * 0.05 || 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / Math.max(1, count - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) {
    ticks.push(Number(v.toPrecision(12)));
  }
  return ticks;
}

export function decimalsForStep(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 0;
  for (let d = 0; d < 6; d++) {
    const scaled = step * 10 ** d;
    if (Math.abs(scaled - Math.round(scaled)) < 1e-6) return d;
  }
  return 6;
}

export const tickStep = (ticks: number[]): number =>
  ticks.length >= 2 ? ticks[1] - ticks[0] : 0;

export function logTicks(min: number, max: number): number[] {
  if (!(min > 0) || !(max > 0) || !Number.isFinite(min) || !Number.isFinite(max)) return [1, 10];
  const steps = [1, 2, 5];
  const ladder: number[] = [];
  for (let exp = Math.floor(Math.log10(min)) - 1; exp <= Math.ceil(Math.log10(max)) + 1; exp++) {
    for (const s of steps) ladder.push(Number((s * 10 ** exp).toPrecision(12)));
  }
  const lo = [...ladder].reverse().find((v) => v <= min) ?? ladder[0];
  const hi = ladder.find((v) => v >= max) ?? ladder[ladder.length - 1];
  const ticks = ladder.filter((v) => v >= lo && v <= hi);
  return ticks.length >= 3 ? ticks : niceTicks(min, max, 4).filter((v) => v > 0);
}
