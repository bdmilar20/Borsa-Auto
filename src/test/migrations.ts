/**
 * Reads the SQL half of a paired definition for the parity tests.
 *
 * Migrations extend the hosted database, so the live definition of a function
 * or view is the one in the newest migration that (re)creates it. Parity tests
 * read that file rather than the database: CI has no database, and the file is
 * what the next deploy applies. See docs/PROJECT.md → Operational gotchas.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const DIR = path.resolve(__dirname, "../../supabase/migrations");

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface Definition {
  /** Migration file name, for failure messages. */
  file: string;
  /** The migration text from the defining statement to the end of the file. */
  sql: string;
}

/**
 * The newest migration that contains `marker`, cut to start at its last
 * occurrence. Matching ignores case and runs of whitespace, so a later
 * `CREATE OR REPLACE  FUNCTION` is not missed.
 */
export function latestDefinition(marker: string): Definition {
  const files = readdirSync(DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files.reverse()) {
    const text = readFileSync(path.join(DIR, file), "utf8");
    const pattern = new RegExp(marker.trim().split(/\s+/).map(escapeRegExp).join("\\s+"), "gi");
    const at = [...text.matchAll(pattern)].pop()?.index;
    if (at !== undefined) return { file, sql: text.slice(at) };
  }
  throw new Error(`No migration contains "${marker}"`);
}

/** The body of the first dollar-quoted function in `sql` (between the first `$$` pair). */
export function functionBody(sql: string): string {
  const start = sql.indexOf("$$");
  const end = sql.indexOf("$$", start + 2);
  if (start < 0 || end < 0) throw new Error("No $$-quoted body");
  return sql.slice(start + 2, end);
}

/** The single-quoted SQL string literals in `sql`, in order, with '' unescaped. */
export function stringLiterals(sql: string): string[] {
  return [...sql.matchAll(/'((?:[^']|'')*)'/g)].map(([, s]) => s.replace(/''/g, "'"));
}
