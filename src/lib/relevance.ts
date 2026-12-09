import type { MarketModel } from "@/lib/marketModel";
import { MIN_SALES_FOR_RANKING } from "@/lib/marketModel";
import { changeOver } from "@/lib/marketMetrics";
import { decadesSpanned, isCollectorCar, segmentOf } from "@/lib/carContext";

/**
 * What a default list should show first.
 *
 * Raw price history is a poor ranking key: the biggest percentage moves belong to
 * the thinnest markets (a model that sold twice, once cheap and once dear, "rose"
 * 3746%), and alphabetical or volume-only sorts bury the cars people actually
 * trade under obscure makes. These helpers rank by liquidity and recency, boost
 * what the user told us they follow, and keep statistical noise out of movers.
 */

/** What onboarding learned: makes by name, eras as decade buckets (`1980s`). */
export interface Interests {
  makes: string[];
  eras: string[];
}

/**
 * A slug spanning more than this many years ("Mercedes-Benz AMG" 1984-2026,
 * "Toyota Corolla" 1969-2025) is a catch-all: its median mixes unrelated cars, so
 * its moves are noise and it should not be suggested by default.
 */
export const MAX_YEAR_SPAN = 25;

export const yearSpan = (m: Pick<MarketModel, "yearStart" | "yearEnd">) =>
  m.yearStart && m.yearEnd ? m.yearEnd - m.yearStart : 0;

/** Fit for a default list: a collector car, and a specific model rather than an umbrella slug. */
export const isDefaultListable = (m: MarketModel) =>
  isCollectorCar(m) && yearSpan(m) <= MAX_YEAR_SPAN;

/**
 * Default lists drop motorcycles, boats, ordinary modern work trucks (see
 * `isCollectorCar`) and decade-spanning umbrella slugs. Pass `includeNonCollector`
 * where the user asked for the thing by name: search, a direct make page.
 */
export interface ListOptions {
  includeNonCollector?: boolean;
}

const keep = (models: MarketModel[], options?: ListOptions) =>
  options?.includeNonCollector ? models : models.filter(isDefaultListable);

const DAY_MS = 86_400_000;
/** Sales older than this contribute a floor of recency, not zero: a quiet model is still a model. */
const RECENCY_FLOOR = 0.2;
const RECENCY_HALF_LIFE_DAYS = 120;
const MAKE_BOOST = 1.5;
const ERA_BOOST = 1.25;
/** Work trucks that survive the filter (a 1970s F-Series) rank behind collector segments. */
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

/** 1 for a sale today, halving every four months, never below the floor. */
function recency(lastSaleDate: string | null, now: number): number {
  if (!lastSaleDate) return RECENCY_FLOOR;
  const days = Math.max(0, (now - new Date(lastSaleDate).getTime()) / DAY_MS);
  if (Number.isNaN(days)) return RECENCY_FLOOR;
  return Math.max(RECENCY_FLOOR, Math.pow(0.5, days / RECENCY_HALF_LIFE_DAYS));
}

/**
 * `log(1 + sales_12m)` weighted by how recently the model last sold, boosted for
 * makes and eras the user follows. Log damps volume so a Mustang's 400 sales do
 * not drown a 911's 150; it only breaks ties between obscure and mainstream.
 */
export function liquidityScore(
  model: MarketModel,
  interests?: Interests,
  now: number = Date.now(),
): number {
  let score =
    Math.log1p(model.auctionVolume) * recency(model.lastSaleDate, now);
  const segment = segmentOf(model);
  if (segment === "Truck" || segment === "SUV & 4x4") score *= TRUCK_PENALTY;
  if (hasInterests(interests)) {
    if (matchesMake(model, interests)) score *= MAKE_BOOST;
    if (matchesEra(model, interests)) score *= ERA_BOOST;
  }
  return score;
}

/** Best first. Ties fall back to total sales, then name, so the order is stable. */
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

/** Models matching any followed make or era. An empty interest set filters nothing. */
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

/**
 * Volume at which a huge move is believable. Above this a market is deep enough
 * that a +400% run reflects real repricing (a model that went from $60k to $300k
 * across hundreds of sales) rather than one lot.
 */
const DEEP_MARKET_SALES = 100;

/** Largest believable fall, in percent (negative), for a given window; a slug that merges unlike cars falls as easily as it rises. */
export function sanityFloorPercent(months: number): number {
  if (months <= 12) return -50;
  if (months <= 36) return -65;
  return -80;
}

/** Largest believable rise, in percent, for a given window; scaled up for longer windows. */
export function sanityCapPercent(months: number): number {
  if (months <= 12) return 200;
  if (months <= 36) return 400;
  return 1000;
}

/**
 * Whether a model may appear in gainers/losers over `months`.
 *
 * Motorcycles and work trucks are not collector cars ("Honda CR & CRF +258%"), so
 * they are out first. Then four guards, each aimed at a real defect from the baseline dashboard:
 *  1. Volume: fewer than `MIN_SALES_FOR_RANKING` sales in 12 months (24) is too thin; a
 *     rolling median of two sales is just those two sales ("Yugo GV +3746%").
 *  2. Real baseline: the window's starting price must come from an actual month of
 *     sales, not a gap carried forward. A stale carried price compared with today
 *     measures how long the model went unsold, not what the market did.
 *  3. Sanity band: beyond `sanityCapPercent` (or below `sanityFloorPercent`) the figure is almost always a slug that
 *     merges unlike cars (a "GT" slug mixing eras, "Ford GT +2898%") unless volume
 *     is deep enough to trust it.
 */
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
  // The same holds at the other end: a latest price carried forward from an
  // older sale is not today's market.
  if (model.observed && model.observed[history.length - 1] === false)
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
