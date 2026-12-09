import type { MarketModel } from "@/lib/marketModel";
import { rankByRelevance } from "@/lib/relevance";

const MAX_RESULTS = 8;

/** Whole-query token match over make, model and production years. */
export function searchModels(models: MarketModel[], query: string, exclude: string[] = []): MarketModel[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const hits = models.filter((m) => {
    if (exclude.includes(m.id)) return false;
    const hay = `${m.make} ${m.model} ${m.yearStart} ${m.yearEnd}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
  return rankByRelevance(hits).slice(0, MAX_RESULTS);
}
