import type { MarketModel } from "@/lib/marketModel";
import { rankByRelevance } from "@/lib/relevance";
import { tokenMatches } from "@/lib/modelSearch";

const MAX_RESULTS = 8;

/**
 * Every query token must match the make/model text, or (for a four-digit token)
 * fall inside the model's production years. Years are not matched as substrings:
 * "964" must find the Porsche 964, not a 356 built 1960-1964.
 */
export function searchModels(models: MarketModel[], query: string, exclude: string[] = []): MarketModel[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const hits = models.filter((m) => {
    if (exclude.includes(m.id)) return false;
    const name = `${m.make} ${m.model}`;
    return tokens.every((t) => {
      if (tokenMatches(name, t)) return true;
      const year = /^\d{4}$/.test(t) ? Number(t) : null;
      return year != null && m.yearStart > 0 && year >= m.yearStart && year <= (m.yearEnd || m.yearStart);
    });
  });
  return rankByRelevance(hits, undefined, Date.now(), { includeNonCollector: true }).slice(0, MAX_RESULTS);
}
