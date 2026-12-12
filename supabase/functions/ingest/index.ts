// Runs the BaT ingest jobs inside Supabase, on pg_cron's schedule (ADR 0015).
//
// pg_cron calls public.invoke_ingest(job), which POSTs {"job": "live" | "daily"}
// here with the shared secret from Vault in `x-ingest-secret`. The function
// answers 202 at once and finishes the job in the background, so the caller's
// request never waits on BaT. The jobs are the same code GitHub Actions runs
// by hand (scripts/ingest/), and each records its own ingest_runs row.
//
// Deployed with verify_jwt off: the secret check below is the authentication,
// and it fails closed when the secret or the check is missing.

import { runDaily } from "../../../scripts/ingest/daily.ts";
import { runLive } from "../../../scripts/ingest/live.ts";

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

// The platform stops a function after 150 seconds of wall clock on the free
// plan. The daily job stops looking up listings after this long, stores what
// it has, and leaves the rest to the next scheduled call.
const DAILY_BUDGET_MS = 100_000;

const url = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

async function secretMatches(candidate: string): Promise<boolean> {
  if (!candidate || !url || !serviceKey) return false;
  const res = await fetch(`${url}/rest/v1/rpc/ingest_secret_matches`, {
    method: "POST",
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ candidate }),
  });
  return res.ok && (await res.json()) === true;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  if (!(await secretMatches(req.headers.get("x-ingest-secret") ?? ""))) {
    return new Response("Forbidden", { status: 403 });
  }

  const { job } = (await req.json().catch(() => ({}))) as { job?: unknown };
  const env = { SUPABASE_URL: url, SUPABASE_SECRET_KEY: serviceKey, FRESHNESS_MAX_DAYS: "3" };
  let run: Promise<number>;
  if (job === "live") run = runLive({ env });
  else if (job === "daily") run = runDaily({ days: 3, deadline: Date.now() + DAILY_BUDGET_MS, env });
  else return new Response('Body must be {"job": "live"} or {"job": "daily"}', { status: 400 });

  EdgeRuntime.waitUntil(run.then((code) => console.log(`${job} finished with exit code ${code}`)));
  return new Response(JSON.stringify({ started: job }), {
    status: 202,
    headers: { "Content-Type": "application/json" },
  });
});
