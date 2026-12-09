import type { MarketModel } from "@/lib/marketModel";

/** Lowercase, accents stripped: "Sián" and "Murciélago" are typed without them. */
export const fold = (s: string): string =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const compact = (s: string): string => s.replace(/[^a-z0-9]/g, "");

/** Levenshtein distance, stopping early once it exceeds `max`. */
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

/**
 * Whether one typed token matches a model's name. In order:
 * - a plain substring, accents folded ("murcielago", "svj");
 * - a substring once spaces and hyphens are ignored ("f12 tdf", "lp 700");
 * - one typo against a whole word, for tokens of four or more letters, which
 *   is how names that are heard rather than read get typed ("sion" for Sián).
 *   Letters only: numbers are exact.
 */
export function tokenMatches(name: string, token: string): boolean {
  const hay = fold(name);
  const t = fold(token);
  if (hay.includes(t)) return true;
  const ct = compact(t);
  if (ct.length > 0 && compact(hay).includes(ct)) return true;
  // Typos only on words: "2003" must not find a BMW 2002, nor "964" a 965.
  if (t.length < 4 || !/^[a-z]+$/.test(t)) return false;
  return hay.split(/[^a-z0-9]+/).some((w) => w.length >= 4 && within(t, w, 1));
}

/**
 * Whether a model matches a typed query. Every whitespace-separated token must
 * match "make model" (see `tokenMatches`); a four-digit token also matches any
 * production year the model covers ("911 1987").
 */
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
