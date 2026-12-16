import { afterEach, describe, expect, it, vi } from "vitest";
import { upsertAuctions } from "./supabase";

const target = { url: "https://example.supabase.co", secretKey: "sb_secret_test" };

describe("upsertAuctions", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns the rows the table kept, not the rows sent", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json([{ url: "https://bringatrailer.com/listing/a/" }, { url: "https://bringatrailer.com/listing/b/" }], {
        status: 201,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const rows = ["a", "b", "sign-645"].map((s) => ({ url: `https://bringatrailer.com/listing/${s}/` }));

    await expect(upsertAuctions(target, rows, "merge")).resolves.toBe(2);

    const call = fetchMock.mock.calls[0];
    if (!call) throw new Error("Expected Supabase fetch call");
    const [url, init] = call;
    if (!init) throw new Error("Expected Supabase fetch init");
    expect(url).toBe("https://example.supabase.co/rest/v1/auctions?on_conflict=url&select=url");
    expect(new Headers(init.headers).get("apikey")).toBe(target.secretKey);
    expect(new Headers(init.headers).get("Authorization")).toBeNull();
    expect(new Headers(init.headers).get("Prefer")).toBe("resolution=merge-duplicates,return=representation");
  });

  it("sends nothing for an empty batch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(upsertAuctions(target, [], "ignore")).resolves.toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
