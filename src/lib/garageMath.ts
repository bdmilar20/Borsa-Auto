import type { MarketModel } from "@/lib/marketModel";
import { changeBetween } from "@/lib/marketMetrics";
import { modelPoints } from "@/components/charts/adapters";
import type { ChartPoint } from "@/components/charts/types";
import type { GarageCar } from "@/lib/preferences";


type ModelLike = Pick<MarketModel, "priceHistory" | "monthLabels">;

export interface Holding<M extends ModelLike = MarketModel> {
  car: GarageCar;
  model: M;
}

export const marketValueOf = (model: Pick<MarketModel, "priceHistory">): number | null =>
  model.priceHistory.length > 0 ? model.priceHistory[model.priceHistory.length - 1] : null;

export interface GainLoss {
  amount: number;
  percent: number;
}

export function gainLoss(cost: number | null | undefined, value: number | null | undefined): GainLoss | null {
  if (cost == null || cost <= 0 || value == null) return null;
  return { amount: value - cost, percent: changeBetween(cost, value) };
}

export interface GarageTotals {
  costBasis: number;
  marketValue: number;
  costedValue: number;
  costedCount: number;
  change: GainLoss | null;
}

export function totals(holdings: Holding<ModelLike>[], garage = holdings.map(({ car }) => car)): GarageTotals {
  const costBasis = garage.reduce((sum, car) => sum + (car.purchasePrice ?? 0), 0);
  let comparableCost = 0;
  let marketValue = 0;
  let costedValue = 0;
  let costedCount = 0;
  for (const { car, model } of holdings) {
    const value = marketValueOf(model);
    if (value != null) marketValue += value;
    if (car.purchasePrice != null && car.purchasePrice > 0 && value != null) {
      comparableCost += car.purchasePrice;
      costedValue += value;
      costedCount += 1;
    }
  }
  return {
    costBasis,
    marketValue,
    costedValue,
    costedCount,
    change: gainLoss(comparableCost, costedValue),
  };
}

export const monthKey = (iso: string | null | undefined): string | null => {
  if (!iso || !/^\d{4}-\d{2}/.test(iso)) return null;
  return `${iso.slice(0, 7)}-01`;
};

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
      let v = c.byMonth.get(t);
      if (v == null) {
        for (const p of c.points) if (p.t <= t) v = p.v;
      }
      sum += v ?? 0;
    }
    return { t, v: sum };
  });
}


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

export function parseMoney(input: string): number | null {
  const s = input.trim().toLowerCase().replace(/[$,\s]/g, "");
  if (!s) return null;
  const m = /^(\d+(?:\.\d+)?)(k|m)?$/.exec(s);
  if (!m) return null;
  const n = Number(m[1]) * (m[2] === "k" ? 1_000 : m[2] === "m" ? 1_000_000 : 1);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}
