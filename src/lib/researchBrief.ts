/**
 * Research briefs: market reports per make, per index segment and for the whole
 * market, built from the `research_*` materialized views
 * (supabase/migrations/20261210120000_research_results.sql and
 * 20261210120100_research_briefs.sql).
 *
 * Postgres does the aggregation: counts, medians, top sales, price bands and the
 * per-make index. This module maps rows into the shapes the pages draw and
 * derives every percentage change from a history through `marketMetrics`, so a
 * brief can never quote a change its own chart contradicts.
 */

import { changeBetween, changeOver } from "@/lib/marketMetrics";
import type { MarketModel } from "@/lib/marketModel";
import { isMoverEligible } from "@/lib/relevance";
import { monthLabelToIso } from "@/lib/timeAxis";
import { carryLevelsForward, parseLevel } from "@/lib/indexLevels";

export type ScopeKind = "market" | "segment" | "make";

export interface Scope {
  kind: ScopeKind;
  /** The `key` column in the views: `all`, `Blue Chip`, `Porsche`. */
  key: string;
}

export const MARKET_SCOPE: Scope = { kind: "market", key: "all" };

/** `Mercedes-Benz` -> `mercedes-benz`, `Blue Chip` -> `blue-chip`: the URL segment. */
export const scopeSlug = (key: string): string =>
  key
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const scopeId = (s: Scope) => `${s.kind}:${s.key}`;

/** Where a brief lives. The market brief is per month; the others cover twelve months. */
export const briefPath = (s: Scope, month?: string): string =>
  s.kind === "market" ? `/research/market/${(month ?? "").slice(0, 7) || "latest"}` : `/research/${s.kind}/${scopeSlug(s.key)}`;

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

export type Period = "month" | "ttm" | "prior_ttm";

export interface StatsRow {
  period: Period;
  period_start: string;
  period_end: string;
  kind: ScopeKind;
  key: string;
  sold: number;
  bid_to: number;
  median_price: number | string | null;
  sold_usd: number | string | null;
  models: number;
}

export interface PeriodStats {
  period: Period;
  /** ISO first-of-month of the first month covered. */
  start: string;
  /** ISO first-of-month of the last month covered (inclusive). */
  end: string;
  sold: number;
  /** Reserve-not-met results: the lots offered that did not sell. */
  bidTo: number;
  /** Sold as a share of lots offered, 0-100; null with nothing offered. */
  sellThrough: number | null;
  median: number | null;
  soldUsd: number;
  models: number;
}

const num = (v: number | string | null | undefined): number | null => {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const sellThroughOf = (sold: number, bidTo: number): number | null =>
  sold + bidTo > 0 ? (sold / (sold + bidTo)) * 100 : null;

export function toPeriodStats(r: StatsRow): PeriodStats {
  return {
    period: r.period,
    start: r.period_start,
    end: r.period_end,
    sold: r.sold,
    bidTo: r.bid_to,
    sellThrough: sellThroughOf(r.sold, r.bid_to),
    median: num(r.median_price),
    soldUsd: num(r.sold_usd) ?? 0,
    models: r.models,
  };
}

export interface ScopeStats {
  scope: Scope;
  ttm: PeriodStats | null;
  priorTtm: PeriodStats | null;
  /** Calendar months, oldest first; months with no results are absent. */
  months: PeriodStats[];
}

/** Group rows by scope. Rows for any number of scopes and periods may be mixed. */
export function groupStats(rows: StatsRow[]): Map<string, ScopeStats> {
  const out = new Map<string, ScopeStats>();
  for (const r of rows) {
    const scope = { kind: r.kind, key: r.key };
    const id = scopeId(scope);
    let s = out.get(id);
    if (!s) {
      s = { scope, ttm: null, priorTtm: null, months: [] };
      out.set(id, s);
    }
    const p = toPeriodStats(r);
    if (r.period === "ttm") s.ttm = p;
    else if (r.period === "prior_ttm") s.priorTtm = p;
    else s.months.push(p);
  }
  for (const s of out.values()) s.months.sort((a, b) => a.start.localeCompare(b.start));
  return out;
}

/**
 * The latest complete month the views report on: the end of the trailing
 * twelve months. Falls back to the month before today when no ttm row exists.
 */
export function asOfMonth(stats: Iterable<ScopeStats>, today: Date = new Date()): string {
  for (const s of stats) if (s.ttm) return s.ttm.end;
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
  return d.toISOString().slice(0, 10);
}

/** ISO first-of-month `n` months before `iso`. */
export const monthsBefore = (iso: string, n: number): string => {
  const [y, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 10);
};

/** "November 2026". */
export const monthLong = (iso: string): string =>
  new Date(`${iso.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/** A month's stats, or an all-zero placeholder when the scope sold nothing that month. */
export function monthStats(s: ScopeStats | undefined, iso: string): PeriodStats {
  const month = iso.slice(0, 10);
  return (
    s?.months.find((m) => m.start === month) ?? {
      period: "month",
      start: month,
      end: month,
      sold: 0,
      bidTo: 0,
      sellThrough: null,
      median: null,
      soldUsd: 0,
      models: 0,
    }
  );
}

/** Monthly sold counts from 2020 to `asOf`, zero-filled, for the volume bars. */
export function monthlyVolume(s: ScopeStats | undefined, asOf: string): { t: string; v: number }[] {
  const byMonth = new Map((s?.months ?? []).map((m) => [m.start, m.sold]));
  const out: { t: string; v: number }[] = [];
  for (let iso = "2020-01-01"; iso <= asOf; iso = monthsBefore(iso, -1)) {
    out.push({ t: iso, v: byMonth.get(iso) ?? 0 });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Index
// ---------------------------------------------------------------------------

export interface IndexPoint {
  month: string;
  level: number;
  constituents: number;
  published: boolean;
  provisional: boolean;
}

export interface MakeIndexRow {
  make: string;
  month_start: string;
  /** `numeric` arrives as a string; null where the view has no level. */
  level: number | string | null;
  constituents: number;
  window_sales: number;
  published: boolean;
  provisional: boolean;
}

export function groupMakeIndex(rows: MakeIndexRow[]): Map<string, IndexPoint[]> {
  const byMake = new Map<string, (Omit<IndexPoint, "level"> & { level: number | null })[]>();
  for (const r of rows) {
    const p = {
      month: r.month_start,
      // A missing level carries the previous month forward, never 0 (see indexLevels.ts).
      level: parseLevel(r.level),
      constituents: r.constituents,
      published: r.published,
      provisional: r.provisional,
    };
    const list = byMake.get(r.make);
    if (list) list.push(p);
    else byMake.set(r.make, [p]);
  }
  const out = new Map<string, IndexPoint[]>();
  for (const [make, list] of byMake) {
    const points = carryLevelsForward(list.sort((a, b) => a.month.localeCompare(b.month)));
    if (points.length > 0) out.set(make, points);
  }
  return out;
}

/** Points up to and including `asOf`: a brief never reads past the month it reports. */
export const pointsUpTo = (points: IndexPoint[], asOf: string): IndexPoint[] =>
  points.filter((p) => p.month <= asOf);

/**
 * The basket a scope's index must hold before a brief quotes it.
 *
 * Every month of the last twelve must publish (6+ constituents) and none may
 * fall below this many. Measured 2026-12-10: Volkswagen's index, about 11
 * constituents a month, chained -30% over the year while its same-model annual
 * comparison was -1% and its median was flat. Thin chained baskets drift; the
 * makes that clear 15 track a direct comparison within a few points.
 */
export const MIN_RELIABLE_CONSTITUENTS = 15;

export function isIndexReliable(points: IndexPoint[]): boolean {
  if (points.length < 13) return false;
  const year = points.slice(-12);
  return year.every((p) => p.published && p.constituents >= MIN_RELIABLE_CONSTITUENTS);
}

export interface IndexTrend {
  level: number;
  month: string;
  constituents: number;
  /** Null when the history is too short to cover the window. */
  change1y: number | null;
  change5y: number | null;
}

/** Level and 1Y/5Y change at the last point, via `changeOver`. */
export function indexTrend(points: IndexPoint[]): IndexTrend | null {
  if (points.length === 0) return null;
  const levels = points.map((p) => p.level);
  const last = points[points.length - 1];
  return {
    level: last.level,
    month: last.month,
    constituents: last.constituents,
    change1y: levels.length > 12 ? changeOver(levels, 12) : null,
    change5y: levels.length > 60 ? changeOver(levels, 60) : null,
  };
}

// ---------------------------------------------------------------------------
// Movers
// ---------------------------------------------------------------------------

/**
 * A model's history cut to end at `asOf`. `model_price_stats` runs to the
 * current, partial month; a brief for November must not read December. Null
 * when the model's history does not reach `asOf`.
 */
export function truncateTo(model: MarketModel, asOf: string): MarketModel | null {
  const month = asOf.slice(0, 7);
  const idx = model.monthLabels.findIndex((l) => monthLabelToIso(l).slice(0, 7) === month);
  if (idx === -1) return null;
  const end = idx + 1;
  if (end === model.priceHistory.length) return model;
  return {
    ...model,
    priceHistory: model.priceHistory.slice(0, end),
    monthLabels: model.monthLabels.slice(0, end),
    avgPrice: model.priceHistory[idx],
    ...(model.observed ? { observed: model.observed.slice(0, end) } : {}),
    ...(model.sampleSizes ? { sampleSizes: model.sampleSizes.slice(0, end) } : {}),
  };
}

export interface Mover {
  model: MarketModel;
  /** Percent change over the window, from `changeOver`. */
  change: number;
  from: number;
  to: number;
}

export interface Movers {
  gainers: Mover[];
  losers: Mover[];
}

/**
 * A brief's movers are quoted in prose, so they clear a higher bar than the
 * dashboard's list: each endpoint's rolling median must rest on this many sales,
 * and the model must sell `BRIEF_MIN_ANNUAL_SALES` a year. Measured 2026-12-10
 * with the dashboard's floor of five: the November market brief led with a W124
 * 300E sedan "+174.6%", whose rolling median swings $7.8k to $38.6k between
 * adjacent months on four to ten sales, and Porsche's with a Panamera Turbo S
 * "+60.7%" resting on seven and nine.
 */
export const BRIEF_MIN_ENDPOINT_SALES = 10;
export const BRIEF_MIN_ANNUAL_SALES = 24;

const deepEndpoints = (m: MarketModel, months: number): boolean => {
  const sizes = m.sampleSizes;
  if (!sizes) return false;
  const end = sizes.length - 1;
  const start = Math.max(0, end - months);
  return (sizes[start] ?? 0) >= BRIEF_MIN_ENDPOINT_SALES && (sizes[end] ?? 0) >= BRIEF_MIN_ENDPOINT_SALES;
};

/**
 * Biggest risers and fallers among `models` over `months` ending `asOf`.
 *
 * Eligibility starts from the dashboard's (`isMoverEligible`): collector cars
 * only, real (not carried-forward) prices at both ends, and a sanity band for
 * thin markets; then the brief's deeper floors above. A model only counts as a
 * gainer if it rose and as a loser if it fell.
 */
export function briefMovers(
  models: MarketModel[],
  asOf: string,
  months: number,
  limit = 5,
): Movers {
  const movers: Mover[] = [];
  for (const m of models) {
    const t = truncateTo(m, asOf);
    if (!t || t.auctionVolume < BRIEF_MIN_ANNUAL_SALES || !deepEndpoints(t, months)) continue;
    if (!isMoverEligible(t, months)) continue;
    const h = t.priceHistory;
    const from = h[Math.max(0, h.length - 1 - months)];
    const to = h[h.length - 1];
    movers.push({ model: t, change: changeOver(h, months), from, to });
  }
  return {
    gainers: movers
      .filter((m) => m.change > 0)
      .sort((a, b) => b.change - a.change)
      .slice(0, limit),
    losers: movers
      .filter((m) => m.change < 0)
      .sort((a, b) => a.change - b.change)
      .slice(0, limit),
  };
}

// ---------------------------------------------------------------------------
// Top sales and price bands
// ---------------------------------------------------------------------------

export interface TopSaleRow {
  period: "ttm" | "month";
  period_start: string;
  kind: ScopeKind;
  key: string;
  rank: number;
  id: number;
  slug: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  title: string | null;
  url: string | null;
  price: number | string;
  sold_date: string | null;
}

export interface TopSale {
  rank: number;
  id: number;
  slug: string | null;
  /** "1973 Porsche 911 Carrera RS 2.7": built from the model, not BaT's listing title. */
  name: string;
  title: string | null;
  url: string | null;
  price: number;
  soldDate: string | null;
}

/**
 * "1973 Porsche 911 Carrera RS 2.7". Some model names already carry the make
 * ("Ford GT"), so the make is not repeated in front of them.
 */
function saleName(r: Pick<TopSaleRow, "year" | "make" | "model">): string {
  const model = r.model ?? "";
  const make = r.make && !model.toLowerCase().startsWith(`${r.make.toLowerCase()} `) ? r.make : null;
  return [r.year, make, r.model].filter(Boolean).join(" ");
}

export function toTopSales(rows: TopSaleRow[]): TopSale[] {
  return [...rows]
    .sort((a, b) => a.rank - b.rank)
    .map((r) => ({
      rank: r.rank,
      id: r.id,
      slug: r.slug,
      name: saleName(r) || r.title || "Unnamed lot",
      title: r.title,
      url: r.url,
      price: Number(r.price),
      soldDate: r.sold_date,
    }));
}

export const PRICE_BANDS = [
  "Under $10k",
  "$10k–25k",
  "$25k–50k",
  "$50k–100k",
  "$100k–250k",
  "$250k–500k",
  "$500k–1M",
  "$1M+",
] as const;

export interface PriceBandRow {
  band: number;
  sold: number;
}

/** Eight counts, one per band in `PRICE_BANDS` order, zero where no row exists. */
export function toBandCounts(rows: PriceBandRow[]): number[] {
  const counts = PRICE_BANDS.map(() => 0);
  for (const r of rows) if (r.band >= 0 && r.band < counts.length) counts[r.band] += r.sold;
  return counts;
}

// ---------------------------------------------------------------------------
// Comparisons
// ---------------------------------------------------------------------------

/**
 * Below this many sales on either side, a period-over-period comparison of
 * counts, medians or sell-through is not quoted: the change would be noise.
 */
export const MIN_COMPARE_SALES = 30;

export const comparable = (a: PeriodStats | null | undefined, b: PeriodStats | null | undefined) =>
  Boolean(a && b && a.sold >= MIN_COMPARE_SALES && b.sold >= MIN_COMPARE_SALES);

/** Percent change in sales count, via `changeBetween`; null when not comparable. */
export const volumeChange = (cur: PeriodStats | null, prior: PeriodStats | null) =>
  cur && prior && comparable(cur, prior) ? changeBetween(prior.sold, cur.sold) : null;

/** Percent change in median price, via `changeBetween`; null when not comparable. */
export const medianChange = (cur: PeriodStats | null, prior: PeriodStats | null) =>
  cur && prior && comparable(cur, prior) && cur.median && prior.median
    ? changeBetween(prior.median, cur.median)
    : null;
