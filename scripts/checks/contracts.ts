// Data contracts for the views the app and /methodology publish.
//
// Each check is one assertion in the dbt / Soda vocabulary (row_count, not_null,
// unique, accepted_values, accepted_range, relationships, freshness) plus a few
// checks specific to the index method (base month, no gaps). A check has a
// severity: "error" fails the run, "warn" is reported and does not. Why this is a
// hand-written suite over the public API rather than dbt, Soda or Great
// Expectations: ADR 0014.
//
// The functions here are pure, so they are unit-tested against fixtures; data.ts
// fetches the rows and reports.

export type Severity = "error" | "warn";

export interface CheckResult {
  dataset: string;
  check: string;
  severity: Severity;
  ok: boolean;
  /** What was measured; for a failure, the first offending values. */
  detail: string;
}

export interface IndexRow {
  month_start: string | null;
  level: number | string | null;
  published: boolean | null;
  provisional: boolean | null;
}

export interface SegmentRow extends IndexRow {
  segment: string | null;
}

export interface ModelPriceRow {
  slug: string | null;
  parent_slug: string | null;
  make: string | null;
  model: string | null;
  year_min: number | null;
  year_max: number | null;
  sales_total: number | null;
  sales_12m: number | null;
  last_sale_date: string | null;
  first_month: string | null;
  monthly_median: (number | null)[] | null;
  monthly_count: (number | null)[] | null;
}

export interface FreshnessRow {
  source: string;
  last_at: string;
}

// Mirrors INDEX_PARAMS in src/lib/collectorIndex.ts and the index migration;
// contracts.test.ts fails if they drift.
export const INDEX_BASE_MONTH = "2020-01-01";
export const INDEX_BASE_LEVEL = 100;
/** Mirrors SEGMENTS in src/lib/indexSegments.ts. */
export const SEGMENT_KEYS = [
  "Market",
  "Blue Chip",
  "Core",
  "Attainable",
  "American",
  "British",
  "German",
  "Italian",
  "Japanese",
] as const;
/** model_price_stats carries five years of monthly points. */
export const MEDIAN_POINTS = 60;
/**
 * A month-on-month index move this large is possible but suspicious: each model's
 * relative is already clipped to 0.5–2 (ADR 0003), so it warns rather than fails.
 */
export const MAX_MONTHLY_MOVE = 0.2;

const HOUR = 3_600_000;

/**
 * Per source of data_freshness(): warn and error ages, in hours. The errors are
 * set from the published refresh schedule in docs/PROJECT.md, with room for one
 * missed run. latest_result is a calendar date read as its midnight, and the
 * 06:42 ingest only adds yesterday's sales, so it is 55 h old just before an
 * on-time ingest; its limit is the footer's own rule (2 days x LATE_AFTER in
 * src/lib/dataQuality.ts), which fails from the midnight after one missed ingest.
 */
export const FRESHNESS_HOURS: Record<string, { warn: number | null; error: number }> = {
  results_ingest: { warn: 30, error: 48 },
  latest_result: { warn: null, error: 72 },
  live_sync: { warn: 3, error: 24 },
  model_prices: { warn: 3, error: 24 },
  index: { warn: 3, error: 24 },
  price_model: { warn: 30, error: 72 },
  data_quality: { warn: 30, error: 72 },
  watchdog: { warn: 2, error: 6 },
};

// ---------- helpers ----------

const SAMPLE = 5;

function sample(values: unknown[]): string {
  const shown = values.slice(0, SAMPLE).map((v) => JSON.stringify(v));
  return values.length > SAMPLE ? `${shown.join(", ")} and ${values.length - SAMPLE} more` : shown.join(", ");
}

function result(dataset: string, check: string, severity: Severity, bad: unknown[], passDetail: string, label = "offending"): CheckResult {
  return {
    dataset,
    check,
    severity,
    ok: bad.length === 0,
    detail: bad.length === 0 ? passDetail : `${bad.length} ${label}: ${sample(bad)}`,
  };
}

/** "2020-01-01" -> 24240 (months since year 0), for gap arithmetic. */
export function monthIndex(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return y * 12 + (m - 1);
}

export function monthOf(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

function toNumber(v: number | string | null): number | null {
  if (v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function rowCount(dataset: string, rows: unknown[]): CheckResult {
  return { dataset, check: "row_count > 0", severity: "error", ok: rows.length > 0, detail: `${rows.length} rows` };
}

export function notNull<T>(dataset: string, rows: T[], columns: (keyof T)[], key: (row: T) => unknown): CheckResult {
  const bad: unknown[] = [];
  for (const row of rows) {
    const missing = columns.filter((c) => row[c] === null || row[c] === undefined);
    if (missing.length) bad.push(`${String(key(row))}: ${missing.join(", ")}`);
  }
  return result(dataset, `not_null(${columns.join(", ")})`, "error", bad, `${rows.length} rows complete`, "rows with nulls");
}

export function unique<T>(dataset: string, rows: T[], name: string, key: (row: T) => string): CheckResult {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const row of rows) {
    const k = key(row);
    if (seen.has(k)) dupes.add(k);
    seen.add(k);
  }
  return result(dataset, `unique(${name})`, "error", [...dupes], `${seen.size} distinct`, "duplicated keys");
}

/** Months in `months` (sorted or not) that are missing between the first and the last. */
export function monthGaps(months: string[]): string[] {
  const idx = [...new Set(months.map(monthIndex))].sort((a, b) => a - b);
  const gaps: string[] = [];
  for (let i = 1; i < idx.length; i++) {
    for (let m = idx[i - 1] + 1; m < idx[i]; m++) {
      gaps.push(`${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}-01`);
    }
  }
  return gaps;
}

// ---------- index series ----------

/**
 * Checks one index series (the headline or one segment): base month, no gaps,
 * positive levels, plausible moves, only the latest month provisional, and the
 * latest month current.
 */
export function seriesChecks(dataset: string, rows: IndexRow[], now: Date): CheckResult[] {
  const series = rows
    .filter((r): r is IndexRow & { month_start: string } => r.month_start !== null)
    .sort((a, b) => a.month_start.localeCompare(b.month_start));
  const out: CheckResult[] = [];
  if (series.length === 0) {
    out.push({ dataset, check: "series present", severity: "error", ok: false, detail: "no months" });
    return out;
  }

  const first = series[0];
  const baseLevel = toNumber(first.level);
  out.push({
    dataset,
    check: `base month ${INDEX_BASE_MONTH} = ${INDEX_BASE_LEVEL}`,
    severity: "error",
    ok: first.month_start === INDEX_BASE_MONTH && baseLevel === INDEX_BASE_LEVEL,
    detail: `first month ${first.month_start} at ${String(first.level)}`,
  });

  const gaps = monthGaps(series.map((r) => r.month_start));
  out.push(result(dataset, "no month gaps", "error", gaps, `${series.length} consecutive months`, "missing months"));

  const nonPositive = series.filter((r) => {
    const n = toNumber(r.level);
    return n === null || n <= 0;
  });
  out.push(
    result(dataset, "accepted_range(level > 0)", "error", nonPositive.map((r) => `${r.month_start}: ${String(r.level)}`), "all levels positive"),
  );

  const moves: string[] = [];
  for (let i = 1; i < series.length; i++) {
    const a = toNumber(series[i - 1].level);
    const b = toNumber(series[i].level);
    if (a && b && Math.abs(b / a - 1) > MAX_MONTHLY_MOVE) {
      moves.push(`${series[i].month_start}: ${((b / a - 1) * 100).toFixed(1)}%`);
    }
  }
  out.push(result(dataset, `monthly move within ±${MAX_MONTHLY_MOVE * 100}%`, "warn", moves, "no outsized moves", "months"));

  const earlyProvisional = series.slice(0, -1).filter((r) => r.provisional).map((r) => r.month_start);
  out.push(result(dataset, "only the latest month provisional", "error", earlyProvisional, "ok", "earlier provisional months"));

  const latest = series[series.length - 1].month_start;
  const behind = monthIndex(monthOf(now)) - monthIndex(latest);
  out.push({
    dataset,
    check: "freshness(latest month)",
    // One month behind happens for an hour after midnight on the 1st, before the
    // :12 refresh; more than that means the refresh has stopped.
    severity: behind > 1 ? "error" : "warn",
    ok: behind <= 0,
    detail: `latest month ${latest}, current ${monthOf(now)}`,
  });
  return out;
}

export function indexChecks(rows: IndexRow[], now: Date): CheckResult[] {
  const ds = "collector_car_index";
  return [
    rowCount(ds, rows),
    notNull(ds, rows, ["month_start", "level", "published", "provisional"], (r) => r.month_start),
    unique(ds, rows, "month_start", (r) => String(r.month_start)),
    ...seriesChecks(ds, rows, now),
  ];
}

export function segmentChecks(rows: SegmentRow[], headline: IndexRow[], now: Date): CheckResult[] {
  const ds = "collector_index_segments";
  const out: CheckResult[] = [
    rowCount(ds, rows),
    notNull(ds, rows, ["segment", "month_start", "level", "published", "provisional"], (r) => `${r.segment} ${r.month_start}`),
    unique(ds, rows, "segment, month_start", (r) => `${r.segment} ${r.month_start}`),
  ];

  const accepted = new Set<string>(SEGMENT_KEYS);
  const present = new Set(rows.map((r) => String(r.segment)));
  out.push(result(ds, "accepted_values(segment)", "error", [...present].filter((s) => !accepted.has(s)), `${present.size} segments`, "unknown segments"));
  out.push(result(ds, "every segment present", "error", SEGMENT_KEYS.filter((s) => !present.has(s)), "all present", "missing segments"));

  // Each segment is a series in its own right; report a failing check once,
  // naming the segments, instead of nine times.
  const bySegment = new Map<string, SegmentRow[]>();
  for (const r of rows) {
    if (r.segment === null) continue;
    bySegment.set(r.segment, [...(bySegment.get(r.segment) ?? []), r]);
  }
  const perCheck = new Map<string, { severity: Severity; failures: string[] }>();
  for (const [segment, series] of bySegment) {
    for (const c of seriesChecks(ds, series, now)) {
      const entry = perCheck.get(c.check) ?? { severity: c.severity, failures: [] };
      if (!c.ok) {
        entry.failures.push(`${segment} (${c.detail})`);
        if (c.severity === "error") entry.severity = "error";
      }
      perCheck.set(c.check, entry);
    }
  }
  for (const [check, { severity, failures }] of perCheck) {
    out.push(result(ds, `${check}, per segment`, severity, failures, `${bySegment.size} segments`, "segments"));
  }

  // relationships: the headline view is the Market segment, row for row.
  const market = new Map(rows.filter((r) => r.segment === "Market").map((r) => [r.month_start, toNumber(r.level)]));
  const mismatched = headline
    .filter((r) => market.get(r.month_start) !== toNumber(r.level))
    .map((r) => `${r.month_start}: ${String(r.level)} vs ${String(market.get(r.month_start) ?? "missing")}`);
  if (market.size !== headline.length) mismatched.push(`row counts ${headline.length} vs ${market.size}`);
  out.push(result(ds, "collector_car_index = Market segment", "error", mismatched, `${headline.length} months match`, "differences"));
  return out;
}

// ---------- model prices ----------

export function modelPriceChecks(rows: ModelPriceRow[], now: Date): CheckResult[] {
  const ds = "model_price_stats";
  const today = now.toISOString().slice(0, 10);
  const maxYear = now.getUTCFullYear() + 1;
  const slugs = new Set(rows.map((r) => r.slug));
  const out: CheckResult[] = [
    rowCount(ds, rows),
    notNull(
      ds,
      rows,
      ["slug", "make", "model", "sales_total", "sales_12m", "last_sale_date", "first_month", "monthly_median", "monthly_count"],
      (r) => r.slug,
    ),
    unique(ds, rows, "slug", (r) => String(r.slug)),
  ];

  const badLength = rows
    .filter((r) => r.monthly_median?.length !== MEDIAN_POINTS || r.monthly_count?.length !== MEDIAN_POINTS)
    .map((r) => `${r.slug}: ${r.monthly_median?.length ?? 0}/${r.monthly_count?.length ?? 0}`);
  out.push(result(ds, `${MEDIAN_POINTS} monthly points`, "error", badLength, "all rows", "rows"));

  const badMedian: string[] = [];
  for (const r of rows) {
    const values = r.monthly_median ?? [];
    const i = values.findIndex((v) => v !== null && !(Number.isFinite(v) && v > 0));
    if (i >= 0) badMedian.push(`${r.slug}[${i}]: ${String(values[i])}`);
  }
  out.push(result(ds, "accepted_range(monthly_median > 0)", "error", badMedian, "every median positive", "rows"));

  // A model sold inside the five-year window has at least one median there; a
  // model whose last sale is older legitimately has none.
  const noMedian = rows
    .filter((r) => r.last_sale_date && r.first_month && r.last_sale_date >= r.first_month)
    .filter((r) => (r.monthly_median ?? []).every((v) => v === null))
    .map((r) => `${r.slug} (last sale ${r.last_sale_date})`);
  out.push(result(ds, "sold in window -> has a median", "error", noMedian, "ok", "rows"));

  const badCounts = rows
    .filter((r) => r.sales_total !== null && r.sales_12m !== null && (r.sales_12m < 0 || r.sales_12m > r.sales_total || r.sales_total < 1))
    .map((r) => `${r.slug}: 12m ${r.sales_12m}, total ${r.sales_total}`);
  out.push(result(ds, "0 <= sales_12m <= sales_total, sales_total >= 1", "error", badCounts, "ok", "rows"));

  const badYears = rows
    .filter((r) => r.year_min !== null && r.year_max !== null)
    .filter((r) => r.year_min !== null && r.year_max !== null && (r.year_min > r.year_max || r.year_min < 1885 || r.year_max > maxYear))
    .map((r) => `${r.slug}: ${r.year_min}-${r.year_max}`);
  out.push(result(ds, `accepted_range(1885 <= year_min <= year_max <= ${maxYear})`, "error", badYears, "ok", "rows"));

  const future = rows.filter((r) => r.last_sale_date && r.last_sale_date > today).map((r) => `${r.slug}: ${r.last_sale_date}`);
  out.push(result(ds, "last_sale_date not in the future", "error", future, `none after ${today}`, "rows"));

  // A parent page with no stock vehicle lots of its own drops out of the view, so
  // an orphan is a known edge case (ADR 0005), reported rather than failed.
  const orphans = rows.filter((r) => r.parent_slug && !slugs.has(r.parent_slug)).map((r) => `${r.slug} -> ${r.parent_slug}`);
  out.push(result(ds, "relationships(parent_slug -> slug)", "warn", orphans, "every parent present", "orphans"));
  return out;
}

// ---------- auctions, via the data-quality funnel ----------

/**
 * The anon role has a 3 s statement timeout, and a filtered count over the
 * 255k-row `auctions` table takes longer, so the source table is checked through
 * `data_quality_funnel`: one row per stage, rebuilt daily at 07:40 UTC from every
 * `auctions` row. Measured bounds and the full profile: docs/PROJECT.md, Data
 * quality → Source profile.
 */
export interface FunnelRow {
  stage: string | null;
  n: number | string | null;
  priced_flag_disagrees: number | string | null;
  reason_disagrees: number | string | null;
}

/** Mirrors STAGES in src/lib/dataQuality.ts; contracts.test.ts fails if they drift. */
export const FUNNEL_STAGES = [
  "reserve_not_met",
  "no_result",
  "non_usd",
  "unmapped",
  "not_vehicle",
  "replica",
  "project",
  "modified",
  "race",
  "priced_other",
  "index",
] as const;

/**
 * Sold share of all results (everything but `reserve_not_met`): 78.6% on
 * 2026-12-11. A move outside this band means outcomes are being misparsed.
 */
export const SELL_THROUGH = [0.6, 0.9] as const;

export function funnelChecks(rows: FunnelRow[]): CheckResult[] {
  const ds = "data_quality_funnel";
  const known = new Set<string>(FUNNEL_STAGES);
  const n = (v: number | string | null) => toNumber(v) ?? 0;
  const total = rows.reduce((s, r) => s + n(r.n), 0);
  const unsold = rows.filter((r) => r.stage === "reserve_not_met").reduce((s, r) => s + n(r.n), 0);
  const share = total > 0 ? (total - unsold) / total : 0;
  const disagree = (col: "priced_flag_disagrees" | "reason_disagrees") =>
    rows.filter((r) => n(r[col]) !== 0).map((r) => `${r.stage}: ${n(r[col])}`);
  return [
    { dataset: ds, check: "results > 0", severity: "error", ok: total > 0, detail: `${total} results` },
    unique(ds, rows, "stage", (r) => String(r.stage)),
    result(ds, "accepted_values(stage)", "error", rows.map((r) => String(r.stage)).filter((s) => !known.has(s)), `${rows.length} stages`, "unknown stages"),
    // auctions.is_priced (kept by the ingest trigger) must match the classifier.
    result(ds, "is_priced agrees with the stage", "error", disagree("priced_flag_disagrees"), "0 rows disagree", "stages"),
    // comparable_exclusion_reason() must use the same patterns as is_comparable_sale().
    result(ds, "exclusion reason agrees with is_comparable_sale", "error", disagree("reason_disagrees"), "0 rows disagree", "stages"),
    {
      dataset: ds,
      check: `sell-through between ${SELL_THROUGH[0] * 100}% and ${SELL_THROUGH[1] * 100}%`,
      severity: "warn",
      ok: share >= SELL_THROUGH[0] && share <= SELL_THROUGH[1],
      detail: `${(share * 100).toFixed(1)}% (${total - unsold} of ${total})`,
    },
  ];
}

// ---------- freshness ----------

export function freshnessChecks(rows: FreshnessRow[], now: Date): CheckResult[] {
  const ds = "data_freshness()";
  const out: CheckResult[] = [];
  const bySource = new Map(rows.map((r) => [r.source, r]));
  for (const [source, limits] of Object.entries(FRESHNESS_HOURS)) {
    const row = bySource.get(source);
    const at = row ? Date.parse(row.last_at) : NaN;
    if (!row || !Number.isFinite(at)) {
      out.push({ dataset: ds, check: `freshness(${source})`, severity: "error", ok: false, detail: row ? `unreadable time ${row.last_at}` : "source missing" });
      continue;
    }
    const hours = (now.getTime() - at) / HOUR;
    const age = `${hours.toFixed(1)} h old (${row.last_at})`;
    if (hours > limits.error) {
      out.push({ dataset: ds, check: `freshness(${source}) < ${limits.error} h`, severity: "error", ok: false, detail: age });
    } else if (limits.warn !== null && hours > limits.warn) {
      out.push({ dataset: ds, check: `freshness(${source}) < ${limits.warn} h`, severity: "warn", ok: false, detail: age });
    } else {
      out.push({ dataset: ds, check: `freshness(${source}) < ${limits.warn ?? limits.error} h`, severity: "error", ok: true, detail: age });
    }
  }
  const unknown = rows.map((r) => r.source).filter((s) => !(s in FRESHNESS_HOURS));
  out.push(result(ds, "every source has a contract", "warn", unknown, `${rows.length} sources`, "sources without limits"));
  return out;
}

// ---------- report ----------

export interface Outcome {
  errors: CheckResult[];
  warnings: CheckResult[];
  passed: CheckResult[];
}

/** "0 failed, 1 warning, 39 passed". */
export function counts({ errors, warnings, passed }: Outcome): string {
  return `${errors.length} failed, ${warnings.length} warning${warnings.length === 1 ? "" : "s"}, ${passed.length} passed`;
}

export function summarize(results: CheckResult[]): Outcome {
  return {
    errors: results.filter((r) => !r.ok && r.severity === "error"),
    warnings: results.filter((r) => !r.ok && r.severity === "warn"),
    passed: results.filter((r) => r.ok),
  };
}

function cell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\n/g, " ");
}

/** Markdown for the GitHub job summary: failures first, then the full table. */
export function toMarkdown(results: CheckResult[], now: Date): string {
  const outcome = summarize(results);
  const status = (r: CheckResult) => (r.ok ? "pass" : r.severity === "error" ? "**FAIL**" : "warn");
  const order = (r: CheckResult) => (r.ok ? 2 : r.severity === "error" ? 0 : 1);
  const rows = [...results].sort((a, b) => order(a) - order(b));
  return [
    "## Data contracts",
    "",
    `${counts(outcome)}, at ${now.toISOString()}.`,
    "",
    "| Status | Dataset | Check | Detail |",
    "| --- | --- | --- | --- |",
    ...rows.map((r) => `| ${status(r)} | ${cell(r.dataset)} | ${cell(r.check)} | ${cell(r.detail)} |`),
  ].join("\n");
}
