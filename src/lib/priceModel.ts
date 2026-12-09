/**
 * The hedonic price model, client side.
 *
 * The weights are fitted in Postgres by `refresh_price_model()` (migration
 * 20261209170000_price_model.sql) from every stock BaT sale: log price against
 * model x sale-year fixed effects plus a handful of attributes BaT writes into
 * its titles. This file only reads them and applies them; it fits nothing.
 *
 * A weight is in log points: `exp(coef) - 1` is the % difference in price
 * between two otherwise comparable sales of the same model in the same year.
 * Mileage is an elasticity per log mile, fitted per model and shrunk toward
 * the all-cars figure when a model has few odometer readings.
 *
 * Every weight is an association in sold results, not a cause. "No reserve"
 * reads -27% because sellers hold reserves on their best cars, not because
 * dropping the reserve costs a quarter of the price.
 */

export type FlagTerm = "manual" | "one_owner" | "long_owned" | "no_reserve" | "foreign_spec";
export type TermKey = FlagTerm | "model_year" | "mileage";

export const FLAG_TERMS: readonly FlagTerm[] = [
  "manual",
  "no_reserve",
  "one_owner",
  "long_owned",
  "foreign_spec",
];

const TERM_KEYS: readonly TermKey[] = [...FLAG_TERMS, "model_year", "mileage"];

export const TERM_LABELS: Record<TermKey, string> = {
  manual: "Manual gearbox",
  no_reserve: "No reserve",
  one_owner: "One owner",
  long_owned: "Long-term ownership",
  foreign_spec: "Euro, JDM or RHD spec",
  model_year: "Newer model year",
  mileage: "Mileage",
};

/** Below this many odometer readings a model's own mileage weight is not offered. */
export const MIN_MILEAGE_SALES = 10;
/** Odometers below this read as delivery miles; log(0) is not a price. */
const MILES_FLOOR = 100;
/** A |t| below this is indistinguishable from no effect. */
const SIGNIFICANT_T = 2;

export interface PriceModelTermRow {
  term: string;
  coef: number;
  se: number;
  n: number;
}

export interface PriceModelTerm {
  term: TermKey;
  coef: number;
  se: number;
  /** Sales carrying the attribute (every sale, for model year). */
  n: number;
}

export type PriceModelTerms = Partial<Record<TermKey, PriceModelTerm>>;

export interface ModelDriversRow {
  slug: string;
  n_sales: number;
  n_miles: number;
  ref_miles: number | null;
  mileage_raw: number | null;
  mileage_elasticity: number;
  share_manual: number;
  share_one_owner: number;
  share_long_owned: number;
  share_no_reserve: number;
  share_foreign_spec: number;
  mean_year: number | null;
}

export interface ModelDrivers {
  slug: string;
  nSales: number;
  /** Sales of this model that state their odometer. */
  nMiles: number;
  /** Median odometer of those sales: the mileage the median price describes. */
  refMiles: number | null;
  /** This model's own elasticity before shrinkage; null when it has too few readings. */
  mileageRaw: number | null;
  /** The elasticity to use: shrunk toward the all-cars figure by how noisy the raw one is. */
  mileageElasticity: number;
  /** Share of this model's sales carrying each attribute — the mix behind its median. */
  shares: Record<FlagTerm, number>;
  meanYear: number | null;
}

const isTermKey = (t: string): t is TermKey => (TERM_KEYS as readonly string[]).includes(t);

export function toPriceModelTerms(rows: PriceModelTermRow[]): PriceModelTerms {
  const out: PriceModelTerms = {};
  for (const r of rows) {
    if (!isTermKey(r.term)) continue;
    const coef = Number(r.coef);
    const se = Number(r.se);
    if (!Number.isFinite(coef) || !Number.isFinite(se)) continue;
    out[r.term] = { term: r.term, coef, se, n: Number(r.n) };
  }
  return out;
}

export function toModelDrivers(row: ModelDriversRow | null | undefined): ModelDrivers | null {
  if (!row) return null;
  const num = (v: number | null) => (v == null ? null : Number(v));
  return {
    slug: row.slug,
    nSales: Number(row.n_sales),
    nMiles: Number(row.n_miles),
    refMiles: num(row.ref_miles),
    mileageRaw: num(row.mileage_raw),
    mileageElasticity: Number(row.mileage_elasticity),
    shares: {
      manual: Number(row.share_manual),
      one_owner: Number(row.share_one_owner),
      long_owned: Number(row.share_long_owned),
      no_reserve: Number(row.share_no_reserve),
      foreign_spec: Number(row.share_foreign_spec),
    },
    meanYear: num(row.mean_year),
  };
}

/** A weight as a fraction: 0.0854 log points is +8.9%. */
export const pctEffect = (coef: number): number => Math.expm1(coef);

/**
 * Price change from doubling the miles. A positive elasticity (more miles,
 * higher price) is noise in a thin model, never a real effect, so it reads as
 * no effect rather than as a reason to drive more.
 */
export const perDoubling = (elasticity: number): number => 2 ** Math.min(0, elasticity) - 1;

export const isSignificant = (t: PriceModelTerm): boolean =>
  t.se > 0 && Math.abs(t.coef / t.se) >= SIGNIFICANT_T;

/** Whether this model has enough odometer readings of its own to weigh mileage. */
export const hasOwnMileage = (d: ModelDrivers): boolean =>
  d.nMiles >= MIN_MILEAGE_SALES && d.mileageRaw != null && d.refMiles != null;

/** Sales needed on each side of an attribute before the panel offers it. */
export const MIN_ATTRIBUTE_SALES = 5;

/**
 * Whether an attribute really varies within the model: at least
 * MIN_ATTRIBUTE_SALES sales with it and as many without. A share alone is not
 * enough: one misfiled manual car on a 50-sale paddle-shift model is 2%, and
 * would put a gearbox choice on a car that never offered one.
 */
export const varies = (share: number, nSales: number): boolean =>
  Math.round(share * nSales) >= MIN_ATTRIBUTE_SALES &&
  Math.round((1 - share) * nSales) >= MIN_ATTRIBUTE_SALES;

export interface EstimateInputs {
  /** Odometer; omitted means the model's typical mileage. */
  miles?: number | null;
  /** Model year; omitted means the model's typical year. */
  year?: number | null;
  /** Each attribute: true, false, or omitted for the model's typical mix. */
  flags?: Partial<Record<FlagTerm, boolean>>;
}

/**
 * A price for one specific car of this model.
 *
 * Starts from the model's current median and moves it by each weight times how
 * far this car sits from the mix behind that median: a manual car of a model
 * that is 60% manual moves by 0.4 x the manual weight, not the whole weight.
 * With no inputs the estimate is the median itself.
 */
export function estimatePrice(
  median: number,
  terms: PriceModelTerms,
  drivers: ModelDrivers,
  inputs: EstimateInputs,
): number {
  let logAdj = 0;

  for (const f of FLAG_TERMS) {
    const on = inputs.flags?.[f];
    const t = terms[f];
    if (on === undefined || !t) continue;
    logAdj += t.coef * ((on ? 1 : 0) - drivers.shares[f]);
  }

  const yr = terms.model_year;
  if (inputs.year != null && yr && drivers.meanYear != null) {
    logAdj += yr.coef * (inputs.year - drivers.meanYear);
  }

  if (inputs.miles != null && hasOwnMileage(drivers)) {
    const e = Math.min(0, drivers.mileageElasticity);
    logAdj +=
      e * (Math.log(Math.max(inputs.miles, MILES_FLOOR)) - Math.log(Math.max(drivers.refMiles as number, MILES_FLOOR)));
  }

  return median * Math.exp(logAdj);
}

/** "+8.9%" / "−4.5%", with a real minus sign to match the rest of the app. */
export function formatEffect(fraction: number): string {
  const pct = fraction * 100;
  const digits = Math.abs(pct) < 10 ? 1 : 0;
  const body = Math.abs(pct).toFixed(digits);
  if (Number(body) === 0) return "0%";
  return `${pct > 0 ? "+" : "−"}${body}%`;
}
