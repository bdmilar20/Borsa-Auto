import type { MarketModel } from "@/lib/marketModel";

/**
 * Whether a model matches a typed query. Every whitespace-separated token must
 * appear in "make model"; a four-digit token also matches any production year
 * the model covers ("911 1987").
 */
export function matchesQuery(model: Pick<MarketModel, "make" | "model" | "yearStart" | "yearEnd">, query: string): boolean {
  const name = `${model.make} ${model.model}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => {
      if (name.includes(token)) return true;
      const year = /^\d{4}$/.test(token) ? Number(token) : NaN;
      return !Number.isNaN(year) && year >= model.yearStart && year <= model.yearEnd;
    });
}
