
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

export const MIN_MILEAGE_SALES = 10;
const MILES_FLOOR = 100;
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
  nMiles: number;
  refMiles: number | null;
  mileageRaw: number | null;
  mileageElasticity: number;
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

export const pctEffect = (coef: number): number => Math.expm1(coef);

export const perDoubling = (elasticity: number): number => 2 ** Math.min(0, elasticity) - 1;

export const isSignificant = (t: PriceModelTerm): boolean =>
  t.se > 0 && Math.abs(t.coef / t.se) >= SIGNIFICANT_T;

export const hasOwnMileage = (d: ModelDrivers): boolean =>
  d.nMiles >= MIN_MILEAGE_SALES && d.mileageRaw != null && d.refMiles != null;

export const MIN_ATTRIBUTE_SALES = 5;

export const varies = (share: number, nSales: number): boolean =>
  Math.round(share * nSales) >= MIN_ATTRIBUTE_SALES &&
  Math.round((1 - share) * nSales) >= MIN_ATTRIBUTE_SALES;

export interface EstimateInputs {
  miles?: number | null;
  year?: number | null;
  flags?: Partial<Record<FlagTerm, boolean>>;
}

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

export function formatEffect(fraction: number): string {
  const pct = fraction * 100;
  const digits = Math.abs(pct) < 10 ? 1 : 0;
  const body = Math.abs(pct).toFixed(digits);
  if (Number(body) === 0) return "0%";
  return `${pct > 0 ? "+" : "−"}${body}%`;
}
