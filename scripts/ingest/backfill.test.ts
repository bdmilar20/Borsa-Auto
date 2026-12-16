import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadState } from "./backfill";

describe("loadState", () => {
  it("rejects an unreadable state file instead of starting over", async () => {
    const stateFile = join(await mkdtemp(join(tmpdir(), "backfill-")), "state.json");
    await writeFile(stateFile, "not json");
    await expect(loadState(stateFile)).rejects.toThrow();
  });
});
