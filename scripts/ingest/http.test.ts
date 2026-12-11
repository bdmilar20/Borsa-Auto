// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { fetchWithRetry, parseRetryAfter, retryDelayMs } from "./http";

const respond = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers });

/** A fetch that plays back `outcomes` in order: a status, or an error to throw. */
function scripted(outcomes: (number | Error)[]) {
  const calls: string[] = [];
  const fetchImpl = vi.fn(async (url: string | URL | Request) => {
    calls.push(String(url));
    const next = outcomes.shift();
    if (next instanceof Error) throw next;
    return respond(next ?? 200);
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

const quiet = { sleep: async () => {}, random: () => 0.5 };

describe("parseRetryAfter", () => {
  it("reads seconds and HTTP dates, and ignores anything else", () => {
    const now = Date.parse("2026-12-11T03:00:00Z");
    expect(parseRetryAfter("120", now)).toBe(120_000);
    expect(parseRetryAfter("Fri, 11 Dec 2026 03:00:30 GMT", now)).toBe(30_000);
    expect(parseRetryAfter("Fri, 11 Dec 2026 02:00:00 GMT", now)).toBe(0);
    expect(parseRetryAfter("soon", now)).toBeNull();
    expect(parseRetryAfter(null, now)).toBeNull();
  });
});

describe("retryDelayMs", () => {
  it("draws from zero up to a doubling, capped ceiling (full jitter)", () => {
    expect(retryDelayMs(1, null, { baseDelayMs: 1000, random: () => 0.999 })).toBe(1998);
    expect(retryDelayMs(3, null, { baseDelayMs: 1000, random: () => 0.5 })).toBe(4000);
    expect(retryDelayMs(10, null, { baseDelayMs: 1000, maxDelayMs: 60_000, random: () => 0.5 })).toBe(30_000);
    expect(retryDelayMs(1, null, { random: () => 0 })).toBe(0);
  });

  it("honours Retry-After over the backoff, up to the cap", () => {
    expect(retryDelayMs(1, 7_000, { random: () => 0 })).toBe(7_000);
    expect(retryDelayMs(1, 600_000, { maxDelayMs: 60_000 })).toBe(60_000);
  });
});

describe("fetchWithRetry", () => {
  it("retries 429 and 5xx, then returns the first good response", async () => {
    const { fetchImpl, calls } = scripted([429, 503, 200]);
    const res = await fetchWithRetry("https://x.test/a", {}, { ...quiet, fetchImpl });
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(3);
  });

  it("does not retry a client error such as 404", async () => {
    const { fetchImpl, calls } = scripted([404]);
    const res = await fetchWithRetry("https://x.test/a", {}, { ...quiet, fetchImpl });
    expect(res.status).toBe(404);
    expect(calls).toHaveLength(1);
  });

  it("retries a dropped connection or timeout and rethrows once attempts run out", async () => {
    const timeout = Object.assign(new Error("timed out"), { name: "TimeoutError" });
    const { fetchImpl, calls } = scripted([timeout, new TypeError("fetch failed"), timeout]);
    await expect(fetchWithRetry("https://x.test/a", {}, { ...quiet, fetchImpl, attempts: 3 })).rejects.toThrow("timed out");
    expect(calls).toHaveLength(3);
  });

  it("returns the last 5xx rather than throwing, so the caller's ok check reports it", async () => {
    const { fetchImpl } = scripted([500, 500]);
    const res = await fetchWithRetry("https://x.test/a", {}, { ...quiet, fetchImpl, attempts: 2 });
    expect(res.status).toBe(500);
  });

  it("waits what Retry-After asks", async () => {
    const waits: number[] = [];
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(respond(429, { "Retry-After": "2" }))
      .mockResolvedValueOnce(respond(200)) as unknown as typeof fetch;
    await fetchWithRetry("https://x.test/a", {}, { fetchImpl, sleep: async (ms) => void waits.push(ms) });
    expect(waits).toEqual([2_000]);
  });
});
