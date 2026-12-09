// Minimal PostgREST writer. Ingest runs outside the browser with a Supabase
// secret key (sb_secret_...), which bypasses RLS; never ship it to the client.

import type { AuctionRow } from "./bat.ts";

export interface SupabaseTarget {
  url: string;
  secretKey: string;
}

export function targetFromEnv(env: NodeJS.ProcessEnv = process.env): SupabaseTarget {
  const url = env.SUPABASE_URL ?? env.VITE_SUPABASE_URL;
  const secretKey = env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    throw new Error("Set SUPABASE_URL (or VITE_SUPABASE_URL) and SUPABASE_SECRET_KEY.");
  }
  return { url, secretKey };
}

/**
 * Upserts rows on the unique `url` column.
 *
 * `ignore` keeps the first copy of a listing, which matters during backfill
 * because one listing can appear under more than one BaT model page.
 * `merge` refreshes existing rows and is what scheduled runs use.
 */
export async function upsertAuctions(
  target: SupabaseTarget,
  rows: AuctionRow[],
  onConflict: "ignore" | "merge",
): Promise<void> {
  if (rows.length === 0) return;
  const res = await fetch(`${target.url}/rest/v1/auctions?on_conflict=url`, {
    method: "POST",
    headers: {
      // Secret keys are not JWTs, so they go in apikey only, never Authorization.
      apikey: target.secretKey,
      "Content-Type": "application/json",
      Prefer: `resolution=${onConflict === "ignore" ? "ignore" : "merge"}-duplicates,return=minimal`,
    },
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    throw new Error(`Supabase upsert failed: HTTP ${res.status} ${await res.text()}`);
  }
}
