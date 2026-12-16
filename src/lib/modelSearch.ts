import type { MarketModel } from "@/lib/marketModel";

export const fold = (s: string): string =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const compact = (s: string): string => s.replace(/[^a-z0-9]/g, "");

function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

export function tokenMatches(name: string, token: string): boolean {
  const hay = fold(name);
  const t = fold(token);
  if (hay.includes(t)) return true;
  const ct = compact(t);
  if (ct.length > 0 && compact(hay).includes(ct)) return true;
  if (t.length < 4 || !/^[a-z]+$/.test(t)) return false;
  return hay.split(/[^a-z0-9]+/).some((w) => w.length >= 4 && within(t, w, 1));
}

export function matchesQuery(model: Pick<MarketModel, "make" | "model" | "yearStart" | "yearEnd">, query: string): boolean {
  const name = `${model.make} ${model.model}`;
  return query
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => {
      if (tokenMatches(name, token)) return true;
      const year = /^\d{4}$/.test(token) ? Number(token) : NaN;
      return !Number.isNaN(year) && year >= model.yearStart && year <= model.yearEnd;
    });
}
