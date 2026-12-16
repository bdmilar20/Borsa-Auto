import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const DIR = path.resolve(__dirname, "../../supabase/migrations");

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface Definition {
  file: string;
  sql: string;
}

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

export function functionBody(sql: string): string {
  const start = sql.indexOf("$$");
  const end = sql.indexOf("$$", start + 2);
  if (start < 0 || end < 0) throw new Error("No $$-quoted body");
  return sql.slice(start + 2, end);
}

export function stringLiterals(sql: string): string[] {
  return [...sql.matchAll(/'((?:[^']|'')*)'/g)].map(([, s]) => s.replace(/''/g, "'"));
}
