import type { MarketModel } from "@/lib/marketModel";
import { MIN_ENDPOINT_SALES, MIN_SALES_FOR_RANKING } from "@/lib/marketModel";
import { changeOver } from "@/lib/marketMetrics";
import { decadesSpanned, isCollectorCar, segmentOf } from "@/lib/carContext";


export interface Interests {
  makes: string[];
  eras: string[];
}

export const MAX_YEAR_SPAN = 25;

export const yearSpan = (m: Pick<MarketModel, "yearStart" | "yearEnd">) =>
  m.yearStart && m.yearEnd ? m.yearEnd - m.yearStart : 0;

export const isDefaultListable = (m: MarketModel) =>
  isCollectorCar(m) && yearSpan(m) <= MAX_YEAR_SPAN;

export interface ListOptions {
  includeNonCollector?: boolean;
}

const keep = (models: MarketModel[], options?: ListOptions) =>
  options?.includeNonCollector ? models : models.filter(isDefaultListable);

const DAY_MS = 86_400_000;
const RECENCY_FLOOR = 0.2;
const RECENCY_HALF_LIFE_DAYS = 120;
const MAKE_BOOST = 1.5;
const ERA_BOOST = 1.25;
const DOLLAR_UNIT = 100_000;
const TRUCK_PENALTY = 0.5;

const hasInterests = (i?: Interests): i is Interests =>
  Boolean(i && (i.makes.length > 0 || i.eras.length > 0));

export const matchesMake = (model: MarketModel, interests?: Interests) =>
  Boolean(
    interests?.makes.some((m) => m.toLowerCase() === model.make.toLowerCase()),
  );

export const matchesEra = (model: MarketModel, interests?: Interests) =>
  Boolean(
    interests &&
    interests.eras.length > 0 &&
    decadesSpanned(model).some((d) => interests.eras.includes(d)),
  );

function recency(lastSaleDate: string | null, now: number): number {
  if (!lastSaleDate) return RECENCY_FLOOR;
  const days = Math.max(0, (now - new Date(lastSaleDate).getTime()) / DAY_MS);
  if (Number.isNaN(days)) return RECENCY_FLOOR;
  return Math.max(RECENCY_FLOOR, Math.pow(0.5, days / RECENCY_HALF_LIFE_DAYS));
}

export function liquidityScore(
  model: MarketModel,
  interests?: Interests,
  now: number = Date.now(),
): number {
  const dollarVolume = model.auctionVolume * Math.max(0, model.avgPrice || 0);
  let score = Math.log1p(dollarVolume / DOLLAR_UNIT) * recency(model.lastSaleDate, now);
  const segment = segmentOf(model);
  if (segment === "Truck" || segment === "SUV & 4x4") score *= TRUCK_PENALTY;
  if (hasInterests(interests)) {
    if (matchesMake(model, interests)) score *= MAKE_BOOST;
    if (matchesEra(model, interests)) score *= ERA_BOOST;
  }
  return score;
}

export function rankByRelevance(
  models: MarketModel[],
  interests?: Interests,
  now: number = Date.now(),
  options?: ListOptions,
): MarketModel[] {
  return keep(models, options)
    .map((m) => ({ m, score: liquidityScore(m, interests, now) }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.m.totalSales - a.m.totalSales ||
        `${a.m.make} ${a.m.model}`.localeCompare(`${b.m.make} ${b.m.model}`),
    )
    .map(({ m }) => m);
}

export function filterToInterests(
  models: MarketModel[],
  interests?: Interests,
  options?: ListOptions,
): MarketModel[] {
  const pool = keep(models, options);
  if (!hasInterests(interests)) return pool;
  return pool.filter(
    (m) => matchesMake(m, interests) || matchesEra(m, interests),
  );
}

const DEEP_MARKET_SALES = 100;

export function sanityFloorPercent(months: number): number {
  if (months <= 12) return -50;
  if (months <= 36) return -65;
  return -80;
}

export function sanityCapPercent(months: number): number {
  if (months <= 12) return 200;
  if (months <= 36) return 400;
  return 1000;
}

export function isMoverEligible(
  model: MarketModel,
  months: number,
  options?: ListOptions,
): boolean {
  if (!options?.includeNonCollector && !isDefaultListable(model)) return false;
  if (model.auctionVolume < MIN_SALES_FOR_RANKING) return false;

  const history = model.priceHistory;
  if (history.length < 2) return false;

  const startIndex = Math.max(0, history.length - 1 - months);
  if (model.observed && model.observed[startIndex] === false) return false;
  if (model.observed && model.observed[history.length - 1] === false)
    return false;
  const sizes = model.sampleSizes;
  if (
    sizes &&
    ((sizes[startIndex] ?? 0) < MIN_ENDPOINT_SALES ||
      (sizes[history.length - 1] ?? 0) < MIN_ENDPOINT_SALES)
  )
    return false;

  const change = changeOver(history, months);
  if (model.auctionVolume < DEEP_MARKET_SALES) {
    if (
      change > sanityCapPercent(months) ||
      change < sanityFloorPercent(months)
    )
      return false;
  }
  return true;
}
