import type { MarketModel } from "@/lib/marketModel";
import { changeBetween } from "@/lib/marketMetrics";
import { modelPoints } from "@/components/charts/adapters";
import type { ChartPoint } from "@/components/charts/types";
import type { GarageCar } from "@/lib/preferences";

/**
 * Garage arithmetic. Pure and tested: the page only renders what this returns.
 *
 * "Market value" here is always the model's latest rolling median hammer price,
 * not an appraisal of the owner's car: condition, mileage and options move a
 * single car well away from the median. Percent changes go through
 * `changeBetween`, like every other change in the app.
 */

type ModelLike = Pick<MarketModel, "priceHistory" | "monthLabels">;

export interface Holding<M extends ModelLike = MarketModel> {
  car: GarageCar;
  model: M;
}

/** The model's latest median (last point of its monthly history); null when it has no history. */
export const marketValueOf = (model: Pick<MarketModel, "priceHistory">): number | null =>
  model.priceHistory.length > 0 ? model.priceHistory[model.priceHistory.length - 1] : null;

export interface GainLoss {
  /** Market value minus cost, in dollars. */
  amount: number;
  /** Percent change from cost to value. */
  percent: number;
}

/** Null without a purchase price: there is nothing to measure against. */
export function gainLoss(cost: number | null | undefined, value: number | null | undefined): GainLoss | null {
  if (cost == null || cost <= 0 || value == null) return null;
  return { amount: value - cost, percent: changeBetween(cost, value) };
}

export interface GarageTotals {
  /** Sum of purchase prices over cars that have one. */
  costBasis: number;
  /** Sum of market values over every car with a value. */
  marketValue: number;
  /** Market value of only the cars that have a purchase price, comparable with `costBasis`. */
  costedValue: number;
  /** How many cars carry a purchase price. */
  costedCount: number;
  /** Change on the costed cars; null when no car has a purchase price. */
  change: GainLoss | null;
}

export function totals(holdings: Holding<ModelLike>[]): GarageTotals {
  let costBasis = 0;
  let marketValue = 0;
  let costedValue = 0;
  let costedCount = 0;
  for (const { car, model } of holdings) {
    const value = marketValueOf(model);
    if (value != null) marketValue += value;
    if (car.purchasePrice != null && car.purchasePrice > 0 && value != null) {
      costBasis += car.purchasePrice;
      costedValue += value;
      costedCount += 1;
    }
  }
  return {
    costBasis,
    marketValue,
    costedValue,
    costedCount,
    change: costedCount > 0 ? gainLoss(costBasis, costedValue) : null,
  };
}

/** `2022-03-15` to `2022-03-01`; null for anything that is not an ISO date. */
export const monthKey = (iso: string | null | undefined): string | null => {
  if (!iso || !/^\d{4}-\d{2}/.test(iso)) return null;
  return `${iso.slice(0, 7)}-01`;
};

/**
 * What the whole garage was worth, month by month.
 *
 * Each car contributes its model's monthly median from its start month onward.
 * A car with a purchase date starts there (or at the first month its model has
 * data, if later); a car without one starts at the latest first-month among the
 * undated cars, so the chart never steps up merely because one model has a
 * shorter history. Months before a car's start add nothing, so buying a car
 * after the others shows as a step, which is what happened.
 */
export function portfolioSeries(holdings: Holding<ModelLike>[]): ChartPoint[] {
  const cars = holdings
    .map(({ car, model }) => ({ car, points: modelPoints(model) }))
    .filter((c) => c.points.length > 0);
  if (cars.length === 0) return [];

  const undatedStart = cars
    .filter((c) => !monthKey(c.car.purchaseDate))
    .reduce((latest, c) => (c.points[0].t > latest ? c.points[0].t : latest), "");

  const prepared = cars.map(({ car, points }) => {
    const first = points[0].t;
    const last = points[points.length - 1].t;
    const wanted = monthKey(car.purchaseDate) ?? undatedStart;
    const start = wanted < first ? first : wanted > last ? last : wanted;
    return { start, byMonth: new Map(points.map((p) => [p.t, p.v])), points };
  });

  const earliest = prepared.reduce((min, c) => (c.start < min ? c.start : min), "9999-12-01");
  const months = [...new Set(prepared.flatMap((c) => c.points.map((p) => p.t)))]
    .filter((t) => t >= earliest)
    .sort();

  return months.map((t) => {
    let sum = 0;
    for (const c of prepared) {
      if (t < c.start) continue;
      // A month the model has no point for carries its previous price: the market had no news.
      let v = c.byMonth.get(t);
      if (v == null) {
        for (const p of c.points) if (p.t <= t) v = p.v;
      }
      sum += v ?? 0;
    }
    return { t, v: sum };
  });
}

// ---------------------------------------------------------------------------
// Owned cars as stored in `Preferences.ownedCars` (a text[]): `slug@year`.
// ---------------------------------------------------------------------------

export interface OwnedRef {
  slug: string;
  year: number | null;
}

export const encodeOwned = ({ slug, year }: OwnedRef): string => (year ? `${slug}@${year}` : slug);

export function decodeOwned(value: string): OwnedRef {
  const at = value.lastIndexOf("@");
  if (at === -1) return { slug: value, year: null };
  const year = Number(value.slice(at + 1));
  return { slug: value.slice(0, at), year: Number.isFinite(year) && year > 0 ? year : null };
}

/** Parse a user-typed dollar amount ("$110,000", "110k"); null when empty or not a number. */
export function parseMoney(input: string): number | null {
  const s = input.trim().toLowerCase().replace(/[$,\s]/g, "");
  if (!s) return null;
  const m = /^(\d+(?:\.\d+)?)(k|m)?$/.exec(s);
  if (!m) return null;
  const n = Number(m[1]) * (m[2] === "k" ? 1_000 : m[2] === "m" ? 1_000_000 : 1);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}
