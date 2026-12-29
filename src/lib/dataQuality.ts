
export type Stage =
  | "reserve_not_met"
  | "no_result"
  | "non_usd"
  | "unmapped"
  | "not_vehicle"
  | "replica"
  | "project"
  | "modified"
  | "race"
  | "priced_other"
  | "index";

export type StageGroup = "Not a sale price" | "Not a car we can place" | "Not a stock example" | "Priced";

export interface StageInfo {
  stage: Stage;
  label: string;
  group: StageGroup;
  why: string;
}

export const STAGES: StageInfo[] = [
  {
    stage: "reserve_not_met",
    label: "Reserve not met",
    group: "Not a sale price",
    why: "The high bid did not meet the reserve, so no car changed hands at that price.",
  },
  {
    stage: "no_result",
    label: "No result",
    group: "Not a sale price",
    why: "No outcome or no date in the feed. Expected to be zero.",
  },
  {
    stage: "non_usd",
    label: "Sold in another currency",
    group: "Not a sale price",
    why: "Sold in EUR or GBP. No exchange rate is guessed, so these are left out rather than converted.",
  },
  {
    stage: "unmapped",
    label: "No model",
    group: "Not a car we can place",
    why: "The listing could not be assigned to a model page.",
  },
  {
    stage: "not_vehicle",
    label: "Not a vehicle",
    group: "Not a car we can place",
    why: "Parts, wheels, signs, trailers, kids' cars and other lots BaT files under a car model.",
  },
  {
    stage: "replica",
    label: "Replica or tribute",
    group: "Not a stock example",
    why: "Replicas, recreations, clones, kit cars and continuation cars.",
  },
  {
    stage: "project",
    label: "Project or non-runner",
    group: "Not a stock example",
    why: "Projects, non-runners, rollers, parts cars and barn finds.",
  },
  {
    stage: "modified",
    label: "Modified",
    group: "Not a stock example",
    why: "Restomods, -Style builds, engine swaps, conversions, hot rods and backdates.",
  },
  {
    stage: "race",
    label: "Race car",
    group: "Not a stock example",
    why: "Race, track, rally and drag cars.",
  },
  {
    stage: "priced_other",
    label: "Priced, outside the index",
    group: "Priced",
    why: "Priced on model pages, but not a collector car (motorcycles, boats, modern utility vehicles).",
  },
  {
    stage: "index",
    label: "Priced, in the index",
    group: "Priced",
    why: "Stock collector cars sold in USD: the base the index and segment indexes draw from.",
  },
];

export interface FunnelRow {
  stage: string;
  n: number | string;
  priced_flag_disagrees: number | string;
  reason_disagrees: number | string;
}

export interface FunnelStage extends StageInfo {
  n: number;
  share: number;
}

export interface Funnel {
  stages: FunnelStage[];
  results: number;
  sold: number;
  priced: number;
  indexed: number;
  unknown: number;
  pricedFlagDisagrees: number;
  reasonDisagrees: number;
}

const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0)) || 0;

export const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

export function toFunnel(rows: FunnelRow[]): Funnel {
  const byStage = new Map(rows.map((r) => [r.stage, r]));
  const results = rows.reduce((s, r) => s + num(r.n), 0);
  const count = (stage: Stage) => num(byStage.get(stage)?.n);
  const stages = STAGES.map((info) => ({ ...info, n: count(info.stage), share: ratio(count(info.stage), results) }));
  const known = stages.reduce((s, r) => s + r.n, 0);
  return {
    stages,
    results,
    sold: results - count("reserve_not_met"),
    priced: count("priced_other") + count("index"),
    indexed: count("index"),
    unknown: results - known,
    pricedFlagDisagrees: rows.reduce((s, r) => s + num(r.priced_flag_disagrees), 0),
    reasonDisagrees: rows.reduce((s, r) => s + num(r.reason_disagrees), 0),
  };
}

export interface YearRow {
  sale_year: number;
  results: number;
  sold: number | null;
  priced: number | null;
  indexed: number | null;
}

export interface YearCoverage {
  year: number;
  results: number;
  sold: number;
  priced: number;
  indexed: number;
  pricedShare: number;
}

export const toYearCoverage = (rows: YearRow[]): YearCoverage[] =>
  rows
    .map((r) => {
      const sold = num(r.sold);
      const priced = num(r.priced);
      return { year: num(r.sale_year), results: num(r.results), sold, priced, indexed: num(r.indexed), pricedShare: ratio(priced, sold) };
    })
    .sort((a, b) => a.year - b.year);

export interface CoverageTotals {
  results: number;
  priced: number;
  firstYear: number | null;
}

export const toCoverageTotals = (years: YearCoverage[]): CoverageTotals => ({
  results: years.reduce((s, y) => s + y.results, 0),
  priced: years.reduce((s, y) => s + y.priced, 0),
  firstYear: years.find((y) => y.results > 0)?.year ?? null,
});

export interface MakeRow {
  make: string;
  results: number;
  sold: number | null;
  priced: number | null;
  rule_matched: number | null;
  first_year: number | null;
  last_year: number | null;
}

export interface MakeCoverage {
  make: string;
  results: number;
  sold: number;
  priced: number;
  pricedShare: number;
  ruleMatched: number;
  ruleMatchedShare: number;
  firstYear: number | null;
  lastYear: number | null;
}

export interface MakeCoverageSummary {
  top: MakeCoverage[];
  makes: number;
  pricedMakes: number;
  priced: number;
  ruleMatched: number;
  ruleMatchedShare: number;
}

export function toMakeCoverage(rows: MakeRow[], limit = 15): MakeCoverageSummary {
  const all = rows
    .map((r) => {
      const sold = num(r.sold);
      const priced = num(r.priced);
      const ruleMatched = num(r.rule_matched);
      return {
        make: r.make,
        results: num(r.results),
        sold,
        priced,
        pricedShare: ratio(priced, sold),
        ruleMatched,
        ruleMatchedShare: ratio(ruleMatched, priced),
        firstYear: r.first_year,
        lastYear: r.last_year,
      };
    })
    .sort((a, b) => b.priced - a.priced || a.make.localeCompare(b.make));
  const priced = all.reduce((s, m) => s + m.priced, 0);
  const ruleMatched = all.reduce((s, m) => s + m.ruleMatched, 0);
  return {
    top: all.slice(0, limit),
    makes: all.length,
    pricedMakes: all.filter((m) => m.priced > 0).length,
    priced,
    ruleMatched,
    ruleMatchedShare: ratio(ruleMatched, priced),
  };
}

export interface MetricRow {
  key: string;
  value: number | string | null;
}

export interface QualityMetrics {
  linksThin: number;
  linksEligible: number;
  linksDropped: number;
  indexMonths: number;
  unpublishedMonths: number;
  maxWeightShare: number;
  rules: number;
  models: number;
  variantModels: number;
  refreshedAt: Date | null;
}

const METRIC_KEYS = [
  "outlier:links_thin",
  "outlier:links_eligible",
  "outlier:links_dropped",
  "index:months",
  "index:unpublished_months",
  "index:max_weight_share",
  "mapping:rules",
  "mapping:models",
  "mapping:variant_models",
  "refreshed_at",
];

export const isCount = (v: unknown) => (typeof v === "number" || (typeof v === "string" && v.trim() !== "")) && Number.isFinite(Number(v));

const isEpoch = (seconds: unknown) => Number.isFinite(new Date(Number(seconds) * 1000).getTime());

export const missingMetrics = (rows: MetricRow[]): string[] =>
  METRIC_KEYS.filter((key) => !rows.some((r) => r.key === key && isCount(r.value) && (key !== "refreshed_at" || isEpoch(r.value))));

export const nullableCount = (value: unknown) => value === null || isCount(value);

export function toMetrics(rows: MetricRow[]): QualityMetrics {
  const m = new Map(rows.map((r) => [r.key, num(r.value)]));
  const get = (k: string) => m.get(k) ?? 0;
  const refreshed = m.get("refreshed_at");
  return {
    linksThin: get("outlier:links_thin"),
    linksEligible: get("outlier:links_eligible"),
    linksDropped: get("outlier:links_dropped"),
    indexMonths: get("index:months"),
    unpublishedMonths: get("index:unpublished_months"),
    maxWeightShare: get("index:max_weight_share"),
    rules: get("mapping:rules"),
    models: get("mapping:models"),
    variantModels: get("mapping:variant_models"),
    refreshedAt: refreshed ? new Date(refreshed * 1000) : null,
  };
}


export interface FreshnessRow {
  source: string;
  last_at: string | null;
  expected_every: string;
}

export type FreshnessStatus = "On time" | "Late" | "No data";

export interface FreshnessSource {
  source: string;
  label: string;
  what: string;
  lastAt: Date | null;
  expectedMs: number;
  ageMs: number | null;
  status: FreshnessStatus;
}

export const LATE_AFTER = 1.5;

const SOURCES: Record<string, { label: string; what: string }> = {
  results_ingest: { label: "Results ingest", what: "Last successful daily run of the BaT results ingest" },
  latest_result: { label: "Newest sale", what: "Most recent sale date in the data" },
  live_sync: { label: "Live auctions", what: "Last sync of auctions still running" },
  model_prices: { label: "Model prices", what: "Rolling medians behind every model page" },
  index: { label: "Index", what: "Headline and segment indexes" },
  price_model: { label: "Price model", what: "Attribute weights on car pages" },
  data_quality: { label: "This page", what: "Classification counts shown below" },
  watchdog: { label: "Watchdog", what: "Checks the two ingest jobs for missed runs" },
};

const UNIT_MS: Record<string, number> = {
  sec: 1000,
  min: 60_000,
  hour: 3_600_000,
  day: 86_400_000,
  week: 7 * 86_400_000,
  mon: 30 * 86_400_000,
};

export function parseInterval(text: string): number {
  let ms = 0;
  for (const [, n, unit] of text.matchAll(/(-?\d+(?:\.\d+)?)\s*(sec|min|hour|day|week|mon)\w*/gi)) {
    ms += Number(n) * UNIT_MS[unit.toLowerCase()];
  }
  const clock = text.match(/(-?)(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/);
  if (clock) {
    const sign = clock[1] ? -1 : 1;
    ms += sign * (Number(clock[2]) * 3_600_000 + Number(clock[3]) * 60_000 + Number(clock[4]) * 1000);
  }
  return ms;
}

export function freshnessStatus(ageMs: number | null, expectedMs: number): FreshnessStatus {
  if (ageMs === null) return "No data";
  return ageMs > expectedMs * LATE_AFTER ? "Late" : "On time";
}

export const missingSources = (sources: Pick<FreshnessSource, "source">[]): string[] =>
  Object.keys(SOURCES)
    .filter((key) => !sources.some(({ source }) => source === key))
    .map((key) => SOURCES[key].label);

export function toFreshness(rows: FreshnessRow[], now: Date = new Date()): FreshnessSource[] {
  const order = Object.keys(SOURCES);
  return rows
    .map((r) => {
      const lastAt = r.last_at && Number.isFinite(Date.parse(r.last_at)) ? new Date(r.last_at) : null;
      const expectedMs = parseInterval(r.expected_every);
      const ageMs = lastAt ? Math.max(0, now.getTime() - lastAt.getTime()) : null;
      const meta = SOURCES[r.source] ?? { label: r.source, what: "" };
      return { source: r.source, ...meta, lastAt, expectedMs, ageMs, status: freshnessStatus(ageMs, expectedMs) };
    })
    .sort((a, b) => (order.indexOf(a.source) >>> 0) - (order.indexOf(b.source) >>> 0));
}

export interface DataAsOf {
  date: string;
  delayed: boolean;
  ingestAt: Date | null;
  pricesAt: Date | null;
}

export function formatUtcStamp(d: Date): string {
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

export function toDataAsOf(sources: FreshnessSource[]): DataAsOf | null {
  const latest = sources.find((s) => s.source === "latest_result");
  if (!latest?.lastAt) return null;
  const ingest = sources.find((s) => s.source === "results_ingest");
  return {
    date: latest.lastAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }),
    delayed: latest.status !== "On time" || ingest?.status !== "On time",
    ingestAt: ingest?.lastAt ?? null,
    pricesAt: sources.find((s) => s.source === "model_prices")?.lastAt ?? null,
  };
}


export interface IngestAlertRow {
  id: number;
  job: string;
  opened_at: string;
  resolved_at: string | null;
  last_output_at: string | null;
  dispatches: number;
  last_dispatch_status: number | null;
}

export interface IngestAlert {
  id: number;
  label: string;
  openedAt: Date;
  resolvedAt: Date | null;
  lastOutputAt: Date | null;
  dispatches: number;
  lastDispatchStatus: number | null;
}

const ALERT_SOURCE: Record<string, string> = { daily: "results_ingest", live: "live_sync" };

const timestamp = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));
export const nullableTimestamp = (value: unknown) => value === null || timestamp(value);

export const areIngestAlerts = (body: unknown): body is IngestAlertRow[] =>
  Array.isArray(body) &&
  body.every((r) =>
    typeof r?.job === "string" && Number.isFinite(r.id) && Number.isFinite(r.dispatches) &&
    (r.last_dispatch_status === null || Number.isFinite(r.last_dispatch_status)) &&
    timestamp(r.opened_at) &&
    nullableTimestamp(r.resolved_at) && nullableTimestamp(r.last_output_at),
  );

export function toIngestAlerts(rows: IngestAlertRow[]): IngestAlert[] {
  return rows
    .map((r) => ({
      id: r.id,
      label: SOURCES[ALERT_SOURCE[r.job]]?.label ?? r.job,
      openedAt: new Date(r.opened_at),
      resolvedAt: r.resolved_at ? new Date(r.resolved_at) : null,
      lastOutputAt: r.last_output_at ? new Date(r.last_output_at) : null,
      dispatches: Number(r.dispatches) || 0,
      lastDispatchStatus: r.last_dispatch_status,
    }))
    .sort(
      (a, b) =>
        Number(a.resolvedAt !== null) - Number(b.resolvedAt !== null) || b.openedAt.getTime() - a.openedAt.getTime(),
    );
}

export function describeRestarts(a: Pick<IngestAlert, "dispatches" | "lastDispatchStatus">): string {
  if (a.dispatches === 0) return "Not restarted";
  const times = a.dispatches === 1 ? "once" : `${a.dispatches} times`;
  const accepted = a.lastDispatchStatus === null || (a.lastDispatchStatus >= 200 && a.lastDispatchStatus < 300);
  if (accepted) return `Restarted ${times}`;
  return `Restart refused (HTTP ${a.lastDispatchStatus})`;
}


export function formatShare(share: number, digits = 1): string {
  if (share > 0 && share < 10 ** -(digits + 2)) return `<${(10 ** -digits).toFixed(digits)}%`;
  return `${(share * 100).toFixed(digits)}%`;
}

export function formatAge(ms: number | null): string {
  if (ms === null) return "never";
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

export function formatEvery(ms: number): string {
  if (ms <= 0) return "—";
  if (ms % 86_400_000 === 0) {
    const d = ms / 86_400_000;
    return d === 1 ? "Daily" : `Every ${d} days`;
  }
  if (ms % 3_600_000 === 0) {
    const h = ms / 3_600_000;
    return h === 1 ? "Hourly" : `Every ${h} hours`;
  }
  return `Every ${Math.round(ms / 60_000)} min`;
}
