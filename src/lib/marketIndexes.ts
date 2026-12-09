import type { MarketModel } from "@/lib/marketModel";

/**
 * Segment indexes built from model price histories.
 *
 * An index level is the sales-weighted mean of each member model's price
 * rebased to 100 at the start of the five-year window. Rebasing first means a
 * $400k Aston and a $20k Alfa move the index by their percentage change, not by
 * their dollar change. Only models with a full five-year history and a liquid
 * last year qualify, so a model entering the data mid-window cannot jump the
 * index.
 */

export interface MarketIndex {
  name: string;
  /** Monthly levels, oldest first, starting at 100. */
  series: number[];
  /** Month labels matching `series`. */
  labels: string[];
  models: number;
  sales12m: number;
}

export const INDEX_MIN_SALES_12M = 6;

/** Country of origin for the makes BaT lists most. Makes not listed fall outside regional indexes. */
const REGION_BY_MAKE: Record<string, string> = {
  // German
  Audi: "German", BMW: "German", "Mercedes-Benz": "German", Porsche: "German",
  Volkswagen: "German", Opel: "German", NSU: "German", Borgward: "German", Alpina: "German",
  // Italian
  "Alfa Romeo": "Italian", Ferrari: "Italian", Fiat: "Italian", Lamborghini: "Italian",
  Lancia: "Italian", Maserati: "Italian", Abarth: "Italian", "De Tomaso": "Italian",
  Iso: "Italian", Bizzarrini: "Italian", Pagani: "Italian",
  // British
  "Aston Martin": "British", Jaguar: "British", "Land Rover": "British", Lotus: "British",
  McLaren: "British", MG: "British", Triumph: "British", Austin: "British",
  "Austin-Healey": "British", Bentley: "British", "Rolls-Royce": "British", Mini: "British",
  Morgan: "British", TVR: "British", Sunbeam: "British", AC: "British", Jensen: "British",
  Allard: "British", Ariel: "British", Caterham: "British", Noble: "British",
  // Japanese
  Acura: "Japanese", Datsun: "Japanese", Honda: "Japanese", Lexus: "Japanese",
  Mazda: "Japanese", Mitsubishi: "Japanese", Nissan: "Japanese", Subaru: "Japanese",
  Toyota: "Japanese", Infiniti: "Japanese", Suzuki: "Japanese", Isuzu: "Japanese",
  // American
  AMC: "American", Buick: "American", Cadillac: "American", Chevrolet: "American",
  Chrysler: "American", Dodge: "American", Ford: "American", GMC: "American",
  Jeep: "American", Lincoln: "American", Mercury: "American", Oldsmobile: "American",
  Plymouth: "American", Pontiac: "American", Shelby: "American", Studebaker: "American",
  Packard: "American", International: "American", "AM General": "American",
  Auburn: "American", Cord: "American", Duesenberg: "American", Hudson: "American",
  Nash: "American", DeLorean: "American", Hummer: "American", Tesla: "American",
  Willys: "American", Ram: "American", Saleen: "American", "American Bantam": "American",
  Airstream: "American",
};

export const regionOf = (make: string): string | undefined => REGION_BY_MAKE[make];

const FULL_HISTORY = 60;

/** Null when no model qualifies — the caller shows an empty state, not a flat line. */
export function buildIndex(name: string, models: MarketModel[]): MarketIndex | null {
  const members = models.filter(
    (m) => m.priceHistory.length === FULL_HISTORY && m.auctionVolume >= INDEX_MIN_SALES_12M,
  );
  if (members.length === 0) return null;

  const totalWeight = members.reduce((s, m) => s + m.totalSales, 0);
  const series = Array.from({ length: FULL_HISTORY }, (_, i) => {
    const weighted = members.reduce(
      (s, m) => s + (m.priceHistory[i] / m.priceHistory[0]) * 100 * m.totalSales,
      0,
    );
    return Number((weighted / totalWeight).toFixed(2));
  });

  return {
    name,
    series,
    labels: members[0].monthLabels,
    models: members.length,
    sales12m: members.reduce((s, m) => s + m.auctionVolume, 0),
  };
}

/** The whole-market index first, then one per region, largest first. */
export function buildMarketIndexes(models: MarketModel[]): MarketIndex[] {
  const byRegion = new Map<string, MarketModel[]>();
  for (const m of models) {
    const region = regionOf(m.make);
    if (!region) continue;
    byRegion.set(region, [...(byRegion.get(region) ?? []), m]);
  }

  const regional = [...byRegion.entries()]
    .map(([region, members]) => buildIndex(`${region} Cars Index`, members))
    .filter((idx): idx is MarketIndex => idx !== null)
    .sort((a, b) => b.sales12m - a.sales12m);

  const market = buildIndex("Borsa Market Index", models);
  return market ? [market, ...regional] : regional;
}
