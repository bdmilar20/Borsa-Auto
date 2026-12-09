// Loads a --dry-run NDJSON file into Supabase, 500 rows per request.
//
//   node --env-file-if-exists=.env --env-file-if-exists=.env.local scripts/ingest/load.ts [.cache/bat-backfill.ndjson]

import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import type { AuctionRow } from "./bat.ts";
import { targetFromEnv, upsertAuctions } from "./supabase.ts";

const BATCH_SIZE = 500;

async function main() {
  const file = process.argv[2] ?? ".cache/bat-backfill.ndjson";
  const target = targetFromEnv();
  let batch: AuctionRow[] = [];
  let loaded = 0;

  for await (const line of createInterface({ input: createReadStream(file) })) {
    if (!line.trim()) continue;
    batch.push(JSON.parse(line) as AuctionRow);
    if (batch.length === BATCH_SIZE) {
      await upsertAuctions(target, batch, "ignore");
      loaded += batch.length;
      batch = [];
      if (loaded % 10_000 === 0) console.log(`${loaded} rows sent`);
    }
  }
  await upsertAuctions(target, batch, "ignore");
  console.log(`${loaded + batch.length} rows sent`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
