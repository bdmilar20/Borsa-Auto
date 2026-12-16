import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { dailyIngestOverdue, daysSince, formatSummary, isStale, maxDaysFromEnv, recordRun, writeSummary } from "./runlog";

const now = new Date("2026-12-10T12:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

describe("isStale", () => {
  it("accepts yesterday's sales and the limit itself", () => {
    expect(daysSince("2026-12-09", now)).toBe(1);
    expect(isStale("2026-12-09", now, 3)).toBe(false);
    expect(isStale("2026-12-07", now, 3)).toBe(false);
  });

  it("flags a newest sale past the limit, or none at all", () => {
    expect(isStale("2026-12-06", now, 3)).toBe(true);
    expect(isStale(null, now, 3)).toBe(true);
    expect(isStale(undefined, now, 3)).toBe(true);
  });
});

describe("maxDaysFromEnv", () => {
  it("reads a positive whole number and falls back otherwise", () => {
    expect(maxDaysFromEnv("X", 3, { X: "5" })).toBe(5);
    for (const bad of [undefined, "", "0", "-2", "1.5", "three"]) {
      expect(maxDaysFromEnv("X", 3, { X: bad })).toBe(3);
    }
  });
});

describe("dailyIngestOverdue", () => {
  it("is quiet while the daily ingest succeeds within the limit", () => {
    expect(dailyIngestOverdue(hoursAgo(30), null, now)).toBeNull();
  });

  it("fails when the daily ingest is overdue or has never succeeded", () => {
    expect(dailyIngestOverdue(hoursAgo(40), null, now)).toMatch(/since 2026-12-08T20:00Z/);
    expect(dailyIngestOverdue(null, null, now)).toMatch(/on record/);
  });

  it("fails about once a day rather than every hour", () => {
    expect(dailyIngestOverdue(hoursAgo(40), hoursAgo(5), now)).toBeNull();
    expect(dailyIngestOverdue(hoursAgo(60), hoursAgo(21), now)).not.toBeNull();
  });
});

describe("formatSummary", () => {
  const run = {
    job: "daily" as const,
    startedAt: new Date("2026-12-10T06:17:00.123Z"),
    finishedAt: new Date("2026-12-10T06:19:05Z"),
    status: "succeeded" as const,
    fetched: 1234,
    inserted: 410,
    skipped: 824,
    latestAuctionDate: "2026-12-09",
  };

  it("renders a table with counts, latest date and duration", () => {
    const md = formatSummary(run);
    expect(md).toContain("### Daily results ingest");
    expect(md).toContain("| Fetched | 1,234 |");
    expect(md).toContain("| Latest auction date | 2026-12-09 |");
    expect(md).toContain("| Duration | 125 s |");
    expect(md).toContain("| Started | 2026-12-10T06:17:00Z |");
    expect(md).not.toContain("Removed");
  });

  it("shows removals for the live sync, dashes for unknown counts, and the note", () => {
    const md = formatSummary({ ...run, job: "live", status: "failed", inserted: undefined, removed: 3, note: "Failed: boom" });
    expect(md).toContain("### Live auctions sync");
    expect(md).toContain("| Inserted | — |");
    expect(md).toContain("| Removed | 3 |");
    expect(md).toMatch(/Failed: boom\n$/);
  });
});

describe("writeSummary", () => {
  it("appends to $GITHUB_STEP_SUMMARY and does nothing without it", async () => {
    const file = join(await mkdtemp(join(tmpdir(), "summary-")), "summary.md");
    await writeSummary("one", { GITHUB_STEP_SUMMARY: file });
    await writeSummary("two", { GITHUB_STEP_SUMMARY: file });
    await writeSummary("ignored", {});
    expect(await readFile(file, "utf8")).toBe("one\ntwo\n");
  });
});

describe("recordRun", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("resolves when the run log request fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network down"); }));
    const run = {
      job: "daily" as const,
      startedAt: now,
      finishedAt: now,
      status: "failed" as const,
    };
    await expect(recordRun({ url: "https://example.test", secretKey: "secret" }, run)).resolves.toBeUndefined();
  });
});
