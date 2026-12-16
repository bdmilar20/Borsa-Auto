
import { fetchWithRetry } from "./http.ts";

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

const authHeaders = (target: SupabaseTarget) => ({
  apikey: target.secretKey,
});

export async function existingUrls(target: SupabaseTarget, urls: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  for (let i = 0; i < urls.length; i += 50) {
    const list = urls
      .slice(i, i + 50)
      .map((u) => `"${u}"`)
      .join(",");
    const res = await fetchWithRetry(
      `${target.url}/rest/v1/auctions?select=url&url=in.(${encodeURIComponent(list)})`,
      { headers: authHeaders(target) },
    );
    if (!res.ok) throw new Error(`Supabase select failed: HTTP ${res.status} ${await res.text()}`);
    for (const row of (await res.json()) as { url: string }[]) found.add(row.url);
  }
  return found;
}

export async function upsertAuctions<Row extends { url: string }>(
  target: SupabaseTarget,
  rows: Row[],
  onConflict: "ignore" | "merge",
): Promise<number> {
  if (rows.length === 0) return 0;
  const res = await fetchWithRetry(`${target.url}/rest/v1/auctions?on_conflict=url&select=url`, {
    method: "POST",
    headers: {
      ...authHeaders(target),
      "Content-Type": "application/json",
      Prefer: `resolution=${onConflict === "ignore" ? "ignore" : "merge"}-duplicates,return=representation`,
    },
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    throw new Error(`Supabase upsert failed: HTTP ${res.status} ${await res.text()}`);
  }
  const kept: unknown = await res.json();
  return Array.isArray(kept) ? kept.length : 0;
}
