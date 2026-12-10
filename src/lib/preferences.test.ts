import { describe, expect, it, vi } from "vitest";

// The shared client throws without env vars; the pure helpers never touch it.
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import {
  adoptableItems,
  adoptablePreferences,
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
import { localIdsFor, mergeIds } from "@/lib/watchlist";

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

  it("keeps a stored dashboard grid and drops a malformed one", () => {
    const grid = { lg: [{ i: "index", x: 0, y: 0, w: 12, h: 20 }] };
    expect(normalizePreferences({ layout: { order: [], hidden: [], grid } as never }).layout.grid).toEqual(grid);
    expect(normalizePreferences({ layout: { order: [], hidden: [], grid: [] } as never }).layout).not.toHaveProperty("grid");
    expect(normalizePreferences({ layout: { order: [], hidden: [], grid: "x" } as never }).layout).not.toHaveProperty("grid");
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

describe("adopting data saved before the tables existed", () => {
  it("copies local preferences into a brand-new user's first row", () => {
    const adopted = adoptablePreferences(null, { onboardedAt: "2026-12-09T00:00:00Z", interestsMakes: ["ford"] });
    expect(adopted?.onboardedAt).toBe("2026-12-09T00:00:00Z");
    expect(adopted?.interestsMakes).toEqual(["ford"]);
    expect(adopted?.defaultRange).toBe(DEFAULT_PREFERENCES.defaultRange);
  });
  it("never overwrites an existing remote row", () => {
    expect(adoptablePreferences({ user_id: "u" }, { onboardedAt: "x" })).toBeNull();
  });
  it("adopts nothing when nothing was saved locally", () => {
    expect(adoptablePreferences(null, null)).toBeNull();
    expect(adoptablePreferences(null, {})).toBeNull();
  });
  it("copies local list items only when the remote list is empty", () => {
    expect(adoptableItems([], [1, 2])).toEqual([1, 2]);
    expect(adoptableItems(null, [1])).toEqual([1]);
    expect(adoptableItems([{}], [1])).toEqual([]);
    expect(adoptableItems([], null)).toEqual([]);
  });
  it("does not merge another account's local watchlist", () => {
    expect(localIdsFor(null, "b", ["x"])).toEqual(["x"]);
    expect(localIdsFor("b", "b", ["x"])).toEqual(["x"]);
    expect(localIdsFor("a", "b", ["x"])).toEqual([]);
  });
});
