// Runs the data contracts in contracts.ts against the live public API.
//
//   npm run check:data
//
// Reads with the anon key, exactly as a signed-out visitor does, so a view that
// row-level security or a revoked grant hides fails here too. It never needs, and
// refuses, the service-role key. Exits 1 when any error-severity check fails, and
// writes a job summary plus annotations when it runs in GitHub Actions
// (.github/workflows/data-contracts.yml). Decision: ADR 0014.

import { appendFile } from "node:fs/promises";
import { fetchWithRetry } from "../ingest/http.ts";
import {
  counts,
  freshnessChecks,
  funnelChecks,
  indexChecks,
  modelPriceChecks,
  segmentChecks,
  summarize,
  toMarkdown,
  type CheckResult,
  type FreshnessRow,
  type FunnelRow,
  type IndexRow,
  type ModelPriceRow,
  type SegmentRow,
} from "./contracts.ts";

const PAGE = 1000;

interface Target {
  url: string;
  key: string;
}

function targetFromEnv(env: NodeJS.ProcessEnv): Target {
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see .env.example).");
  // The contract is what the public sees; a privileged key would hide RLS gaps.
  if (key.startsWith("sb_secret_") || /"role"\s*:\s*"service_role"/.test(decodeJwtPayload(key))) {
    throw new Error("check:data reads with the anon key only; refusing a service-role key.");
  }
  return { url: url.replace(/\/$/, ""), key };
}

function decodeJwtPayload(key: string): string {
  const part = key.split(".")[1];
  if (!part) return "";
  try {
    return Buffer.from(part, "base64url").toString("utf8");
  } catch {
    return "";
  }
}

function headers(t: Target): Record<string, string> {
  return { apikey: t.key, Authorization: `Bearer ${t.key}` };
}

/** Every row of a view, paged past PostgREST's 1000-row cap. `query` must order the rows. */
async function selectAll<T>(t: Target, query: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const res = await fetchWithRetry(`${t.url}/rest/v1/${query}`, {
      headers: { ...headers(t), Range: `${from}-${from + PAGE - 1}` },
    });
    if (!res.ok) throw new Error(`GET ${query}: HTTP ${res.status} ${await res.text()}`);
    const page = (await res.json()) as T[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

async function rpc<T>(t: Target, fn: string): Promise<T> {
  const res = await fetchWithRetry(`${t.url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { ...headers(t), "Content-Type": "application/json" },
    body: "{}",
  });
  if (!res.ok) throw new Error(`rpc ${fn}: HTTP ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

/** A dataset that cannot be read at all is itself a failed contract. */
async function guarded(dataset: string, run: () => Promise<CheckResult[]>): Promise<CheckResult[]> {
  try {
    return await run();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return [{ dataset, check: "readable with the anon key", severity: "error", ok: false, detail: message.slice(0, 300) }];
  }
}

function annotate(r: CheckResult): string {
  const level = r.severity === "error" ? "error" : "warning";
  const text = `${r.dataset}: ${r.check}: ${r.detail}`.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  return `::${level} title=Data contract::${text}`;
}

async function main(): Promise<number> {
  const env = process.env;
  const t = targetFromEnv(env);
  const now = new Date();

  const indexCols = "month_start,level,published,provisional";
  let headline: IndexRow[] = [];
  const results = (
    await Promise.all([
      guarded("collector_car_index", async () => {
        headline = await selectAll<IndexRow>(t, `collector_car_index?select=${indexCols}&order=month_start`);
        return indexChecks(headline, now);
      }),
      guarded("model_price_stats", async () =>
        modelPriceChecks(
          await selectAll<ModelPriceRow>(
            t,
            "model_price_stats?select=slug,parent_slug,make,model,year_min,year_max,sales_total,sales_12m,last_sale_date,first_month,monthly_median,monthly_count&order=slug",
          ),
          now,
        ),
      ),
      guarded("data_quality_funnel", async () =>
        funnelChecks(await selectAll<FunnelRow>(t, "data_quality_funnel?select=stage,n,priced_flag_disagrees,reason_disagrees&order=stage")),
      ),
      guarded("data_freshness()", async () => freshnessChecks(await rpc<FreshnessRow[]>(t, "data_freshness"), now)),
    ])
  ).flat();
  // The segment checks compare against the headline series, so they run after it.
  results.push(
    ...(await guarded("collector_index_segments", async () =>
      segmentChecks(
        await selectAll<SegmentRow>(t, `collector_index_segments?select=segment,${indexCols}&order=segment,month_start`),
        headline,
        now,
      ),
    )),
  );

  const outcome = summarize(results);
  const { errors, warnings } = outcome;
  for (const r of results) {
    const tag = r.ok ? "pass" : r.severity === "error" ? "FAIL" : "warn";
    console.log(`${tag.padEnd(4)}  ${r.dataset.padEnd(26)} ${r.check}: ${r.detail}`);
  }
  console.log(`\n${counts(outcome)}.`);

  if (env.GITHUB_ACTIONS) {
    for (const r of [...errors, ...warnings]) console.log(annotate(r));
  }
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, `${toMarkdown(results, now)}\n`);
  return errors.length > 0 ? 1 : 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  },
);
