import type { MarketModel } from "@/lib/marketModel";
import { isCollectorCar } from "@/lib/carContext";
import { filterToInterests, rankByRelevance } from "@/lib/relevance";
import { bandOf, type Answers } from "./answers";

export function starterWatchlist(
  models: MarketModel[],
  answers: Pick<Answers, "makes" | "eras" | "budget">,
  limit = 6,
  now: number = Date.now(),
): MarketModel[] {
  const interests = { makes: answers.makes, eras: answers.eras };
  const band = bandOf(answers.budget);
  const fits = (m: MarketModel) => !band || (m.avgPrice >= band.min && m.avgPrice < band.max);

  const followed = filterToInterests(models, interests);
  const followedIds = new Set(followed.map((m) => m.id));
  const hasInterests = interests.makes.length > 0 || interests.eras.length > 0;

  const tiers: MarketModel[][] = [
    hasInterests ? followed.filter(fits) : [],
    hasInterests ? followed.filter((m) => !fits(m)) : [],
    models.filter((m) => !followedIds.has(m.id) && fits(m)),
    models.filter((m) => !followedIds.has(m.id) && !fits(m)),
  ];
  if (!hasInterests) tiers[2] = models.filter(fits);
  if (!hasInterests) tiers[3] = models.filter((m) => !fits(m));

  const picked: MarketModel[] = [];
  const seen = new Set<string>();
  for (const tier of tiers) {
    const liquid = rankByRelevance(
      tier.filter((m) => m.auctionVolume > 0),
      interests,
      now,
    );
    for (const m of liquid) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      picked.push(m);
      if (picked.length >= limit) return picked;
    }
  }
  return picked;
}

export function topMakes(models: MarketModel[], limit = 24): string[] {
  const volume = new Map<string, number>();
  for (const m of models.filter(isCollectorCar)) volume.set(m.make, (volume.get(m.make) ?? 0) + m.auctionVolume);
  return [...volume.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([make]) => make);
}

export const allMakes = (models: MarketModel[]): string[] =>
  [...new Set(models.map((m) => m.make))].sort((a, b) => a.localeCompare(b));
