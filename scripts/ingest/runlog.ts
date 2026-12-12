// Run reporting for the scheduled ingests: a Markdown job summary on the
// GitHub Actions run page, a row in `ingest_runs`, and a freshness verdict.
//
// A job that finishes without error can still deliver nothing new, so each run
// also checks the newest sale in the database against a limit and fails when
// it is older. GitHub emails the repository owner on a failed scheduled run;
// no other alerting service is involved.

import { appendFile } from "node:fs/promises";
import type { SupabaseTarget } from "./supabase.ts";

export type Job = "daily" | "live";
export type RunStatus = "succeeded" | "stale" | "failed";

export interface RunReport {
  job: Job;
  startedAt: Date;
  finishedAt: Date;
  status: RunStatus;
  fetched?: number;
  inserted?: number;
  skipped?: number;
  removed?: number;
  /** Newest sale date in the database after the run, YYYY-MM-DD. */
  latestAuctionDate?: string | null;
  /** Why the run is stale or failed, in one line. */
  note?: string;
}

const DAY_MS = 86_400_000;

/** Whole days from a YYYY-MM-DD date (taken as UTC midnight) to `now`. */
export function daysSince(date: string, now: Date): number {
  return Math.floor((now.getTime() - Date.parse(`${date}T00:00:00Z`)) / DAY_MS);
}

/**
 * True when the newest sale is more than `maxDays` old, or there is none.
 * BaT closes auctions every day and a day's results land the next morning,
 * so the newest sale is normally one day old.
 */
export function isStale(latest: string | null | undefined, now: Date, maxDays: number): boolean {
  return !latest || daysSince(latest, now) > maxDays;
}

/** Reads a positive whole number of days from the environment, or the default. */
export function maxDaysFromEnv(name: string, fallback: number, env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

const fmt = (n: number | undefined) => (n === undefined ? "—" : n.toLocaleString("en-US"));

/** The job summary, as GitHub-flavoured Markdown. */
export function formatSummary(run: RunReport): string {
  const seconds = Math.round((run.finishedAt.getTime() - run.startedAt.getTime()) / 1000);
  const title = run.job === "daily" ? "Daily results ingest" : "Live auctions sync";
  const rows: [string, string][] = [
    ["Status", run.status],
    ["Fetched", fmt(run.fetched)],
    ["Inserted", fmt(run.inserted)],
    ["Skipped", fmt(run.skipped)],
  ];
  if (run.removed !== undefined) rows.push(["Removed", fmt(run.removed)]);
  rows.push(
    ["Latest auction date", run.latestAuctionDate ?? "—"],
    ["Duration", `${seconds} s`],
    ["Started", run.startedAt.toISOString().replace(/\.\d+Z$/, "Z")],
  );
  const table = ["| | |", "|---|---|", ...rows.map(([k, v]) => `| ${k} | ${v} |`)].join("\n");
  return `### ${title}\n\n${table}\n${run.note ? `\n${run.note}\n` : ""}`;
}

/** Appends to the run page when running in GitHub Actions; a no-op elsewhere. */
export async function writeSummary(markdown: string, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}

export interface Freshness {
  /** Newest sale date in the database, YYYY-MM-DD. */
  latestSaleDate: string | null;
  /** Last successful daily ingest (or, before run history, the newest row written). */
  resultsIngestAt: Date | null;
}

/** Reads the same data_freshness() function the /data page and app footer show. */
export async function fetchFreshness(target: SupabaseTarget): Promise<Freshness> {
  const res = await fetch(`${target.url}/rest/v1/rpc/data_freshness`, {
    method: "POST",
    headers: { apikey: target.secretKey, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!res.ok) throw new Error(`data_freshness failed: HTTP ${res.status} ${await res.text()}`);
  const rows = (await res.json()) as { source: string; last_at: string | null }[];
  const at = (source: string) => rows.find((r) => r.source === source)?.last_at ?? null;
  const latest = at("latest_result");
  const ingest = at("results_ingest");
  return { latestSaleDate: latest ? latest.slice(0, 10) : null, resultsIngestAt: ingest ? new Date(ingest) : null };
}

/** When `job` last finished with `status`, or null if never. */
export async function lastRun(target: SupabaseTarget, job: Job, status: RunStatus): Promise<Date | null> {
  const res = await fetch(
    `${target.url}/rest/v1/ingest_runs?select=finished_at&job=eq.${job}&status=eq.${status}&order=finished_at.desc&limit=1`,
    { headers: { apikey: target.secretKey } },
  );
  if (!res.ok) throw new Error(`ingest_runs read failed: HTTP ${res.status} ${await res.text()}`);
  const rows = (await res.json()) as { finished_at: string }[];
  return rows[0] ? new Date(rows[0].finished_at) : null;
}

/**
 * The daily ingest cannot report a run that never started (GitHub drops or
 * disables scheduled runs), so the hourly live sync checks on it. Returns a
 * reason to fail when the daily ingest has not succeeded within `maxHours`,
 * unless a live run already failed for that within `quietHours`, which keeps
 * it to about one failed-run email a day rather than one an hour.
 */
export function dailyIngestOverdue(
  lastDailySuccess: Date | null,
  lastLiveStale: Date | null,
  now: Date,
  maxHours = 36,
  quietHours = 20,
): string | null {
  const hours = (d: Date) => (now.getTime() - d.getTime()) / 3_600_000;
  if (lastDailySuccess && hours(lastDailySuccess) <= maxHours) return null;
  if (lastLiveStale && hours(lastLiveStale) < quietHours) return null;
  const since = lastDailySuccess ? `since ${lastDailySuccess.toISOString().slice(0, 16)}Z` : "on record";
  return `Stale: the daily results ingest has not succeeded ${since} (limit ${maxHours} h). Check ingest_runs and the "ingest" Edge Function logs.`;
}

/**
 * Records the run. Never throws: a run that cannot be logged still reports
 * through its exit code and job summary.
 */
export async function recordRun(target: SupabaseTarget, run: RunReport, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const runId = Number(env.GITHUB_RUN_ID);
  try {
    const res = await fetch(`${target.url}/rest/v1/ingest_runs`, {
      method: "POST",
      headers: { apikey: target.secretKey, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({
        job: run.job,
        started_at: run.startedAt.toISOString(),
        finished_at: run.finishedAt.toISOString(),
        status: run.status,
        fetched: run.fetched ?? null,
        inserted: run.inserted ?? null,
        skipped: run.skipped ?? null,
        removed: run.removed ?? null,
        latest_auction_date: run.latestAuctionDate ?? null,
        error: run.status === "succeeded" ? null : (run.note ?? null)?.slice(0, 2000),
        github_run_id: Number.isInteger(runId) && runId > 0 ? runId : null,
      }),
    });
    if (!res.ok) console.error(`Could not record the run: HTTP ${res.status} ${await res.text()}`);
  } catch (err) {
    console.error("Could not record the run:", err);
  }
}

/** Summary + record, then the exit code the job should end with. */
export async function finishRun(target: SupabaseTarget | null, run: RunReport): Promise<number> {
  await writeSummary(formatSummary(run));
  if (target) await recordRun(target, run);
  if (run.note) console.log(run.note);
  return run.status === "succeeded" ? 0 : 1;
}
