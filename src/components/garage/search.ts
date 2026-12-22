import type { MarketModel } from "@/lib/marketModel";
import { rankByRelevance } from "@/lib/relevance";
import { tokenMatches } from "@/lib/modelSearch";

const MAX_RESULTS = 8;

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
