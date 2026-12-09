import { describe, expect, it, vi } from "vitest";

// The shared client throws without env vars; the pure helpers never touch it.
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import {
  DEFAULT_PREFERENCES,
  isMissingTable,
  mergePreferences,
  normalizePreferences,
  preferencesFromRow,
  preferencesToRow,
  sortWatchlists,
  toInterests,
  upsertById,
} from "@/lib/preferences";
import { mergeIds } from "@/lib/watchlist";

describe("preferences", () => {
  it("has the documented defaults", () => {
    expect(DEFAULT_PREFERENCES.defaultRange).toBe("1Y");
    expect(DEFAULT_PREFERENCES.density).toBe("comfortable");
    expect(DEFAULT_PREFERENCES.layout).toEqual({ order: [], hidden: [] });
    expect(DEFAULT_PREFERENCES.pinnedIndexes).toEqual([]);
  });

  it("normalizes partial and malformed stored values", () => {
    const p = normalizePreferences({ density: "compact", layout: { order: ["a"] } as never });
    expect(p.density).toBe("compact");
    expect(p.layout).toEqual({ order: ["a"], hidden: [] });
    expect(p.defaultRange).toBe("1Y");
    expect(normalizePreferences(null)).toEqual(DEFAULT_PREFERENCES);
  });

  it("merges patches without losing other fields", () => {
    const next = mergePreferences(DEFAULT_PREFERENCES, { interestsMakes: ["Porsche"] });
    expect(next.interestsMakes).toEqual(["Porsche"]);
    expect(next.density).toBe("comfortable");
    expect(toInterests(next)).toEqual({ makes: ["Porsche"], eras: [] });
  });

  it("round-trips through the row shape", () => {
    const p = mergePreferences(DEFAULT_PREFERENCES, { budget: "50-100k", pinnedIndexes: ["German"] });
    const row = preferencesToRow("u1", p);
    expect(row.user_id).toBe("u1");
    expect(preferencesFromRow(row)).toEqual(p);
    expect(preferencesFromRow(null)).toEqual(DEFAULT_PREFERENCES);
  });
});

describe("isMissingTable", () => {
  it("recognises the missing-table signals", () => {
    expect(isMissingTable({ code: "42P01" })).toBe(true);
    expect(isMissingTable({ code: "PGRST205" })).toBe(true);
    expect(isMissingTable({ status: 404 })).toBe(true);
    expect(isMissingTable({ code: "42501" })).toBe(false);
    expect(isMissingTable(null)).toBe(false);
  });
});

describe("list helpers", () => {
  it("sorts watchlists by position then name", () => {
    const lists = [
      { id: "b", name: "B", modelSlugs: [], position: 1 },
      { id: "a", name: "A", modelSlugs: [], position: 1 },
      { id: "z", name: "Watchlist", modelSlugs: [], position: 0 },
    ];
    expect(sortWatchlists(lists).map((l) => l.id)).toEqual(["z", "a", "b"]);
  });
  it("upserts by id", () => {
    expect(upsertById([{ id: "1", v: 1 }], { id: "1", v: 2 })).toEqual([{ id: "1", v: 2 }]);
    expect(upsertById([{ id: "1", v: 1 }], { id: "2", v: 2 })).toHaveLength(2);
  });
  it("merges default watchlist ids keeping remote first", () => {
    expect(mergeIds(["a", "b"], ["b", "c"])).toEqual(["a", "b", "c"]);
  });
});
