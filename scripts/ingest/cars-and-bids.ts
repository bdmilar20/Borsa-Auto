import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { targetFromEnv, upsertAuctions } from "./supabase.ts";

const listingUrl = z.string().regex(
  /^https:\/\/carsandbids\.com\/auctions\/[a-zA-Z0-9]+\/[a-z0-9-]+\/?(?:[?#][^\s]*)?$/,
  "Expected a Cars & Bids auction URL",
).transform((value) => {
  const url = new URL(value);
  return url.origin + url.pathname.replace(/\/$/, "");
});

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Expected a real calendar date");

const requiredText = z.string().trim().min(1).max(300);
const auction = z.object({
  url: listingUrl,
  title: requiredText,
  make: requiredText,
  model: requiredText,
  year: z.number().int().min(1886).max(new Date().getUTCFullYear() + 2),
  ended_on: date,
  outcome: z.enum(["sold", "bid_to"]),
  amount_usd: z.number().int().positive().safe(),
  has_reserve: z.boolean().nullable().default(null),
  bid_count: z.number().int().nonnegative().safe().nullable().default(null),
  mileage: z.number().int().nonnegative().safe().nullable().default(null),
}).refine((row) => row.outcome !== "bid_to" || row.has_reserve !== false, {
  path: ["has_reserve"],
  message: "A reserve-not-met result cannot be a no-reserve auction",
});

function parseAuction(line: string) {
  const result = auction.parse(JSON.parse(line));
  return {
    url: result.url,
    title: result.title,
    make: result.make,
    model: result.model,
    year: result.year,
    sold_date: result.ended_on,
    outcome: result.outcome,
    sold_price: result.amount_usd,
    sold_price_usd: result.amount_usd,
    currency: "USD",
    has_reserve: result.has_reserve,
    reserve_met: result.outcome === "sold",
    mileage: result.mileage,
    bid_count: result.bid_count,
    source: "carsandbids",
  };
}

export function parseCarsAndBidsExport(contents: string) {
  const rows = new Map<string, ReturnType<typeof parseAuction>>();
  const lines = contents.split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    try {
      const row = parseAuction(line);
      const existing = rows.get(row.url);
      if (existing && JSON.stringify(existing) !== JSON.stringify(row)) {
        throw new Error(`Conflicting results for ${row.url}`);
      }
      rows.set(row.url, row);
    } catch (error) {
      const detail = error instanceof z.ZodError
        ? error.issues.map(({ path, message }) => `${path.join(".") || "row"}: ${message}`).join(", ")
        : error instanceof SyntaxError ? "Invalid JSON" : String(error);
      throw new Error(`Line ${index + 1}: ${detail}`);
    }
  }
  if (rows.size === 0) throw new Error("The file contains no auction results.");
  return [...rows.values()];
}

async function main() {
  const { values, positionals } = parseArgs({
    options: { write: { type: "boolean" }, help: { type: "boolean" } },
    allowPositionals: true,
  });
  if (values.help) {
    console.log("Usage: node scripts/ingest/cars-and-bids.ts <results.ndjson> [--write]");
    return;
  }
  if (positionals.length !== 1) throw new Error("Provide one NDJSON file. See --help.");
  const [file] = positionals;
  const rows = parseCarsAndBidsExport(await readFile(file, "utf8"));
  const sold = rows.filter((row) => row.outcome === "sold").length;
  console.log(`Validated ${rows.length} unique results (${sold} sold, ${rows.length - sold} bid to).`);
  if (!values.write) return;

  const target = targetFromEnv();
  const batchSize = 500;
  for (let offset = 0; offset < rows.length; offset += batchSize) {
    const batch = rows.slice(offset, offset + batchSize);
    await upsertAuctions(target, batch, "ignore");
    console.log(`Submitted ${offset + batch.length} of ${rows.length} rows (existing URLs skipped).`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
