// HTTP with a timeout and bounded retries, shared by every ingest request.
//
// Retries cover transient failures only: a dropped connection, a timeout,
// 408, 429 and 5xx. Each wait is exponential backoff with full jitter (a random
// delay up to the exponential ceiling), unless the server sent Retry-After,
// which wins. Every request the ingest makes is safe to repeat: BaT reads are
// GETs or read-only POSTs, and Supabase writes are upserts on a natural key or
// deletes by a fixed cutoff. Why it is hand-rolled: ADR 0013.

import { sleep as defaultSleep } from "./timers.ts";

export interface RetryOptions {
  /** Attempts in total, the first included. */
  attempts?: number;
  /** Per-attempt limit; a request that hangs past it is aborted and retried. */
  timeoutMs?: number;
  /** Ceiling of the first backoff; it doubles each attempt. */
  baseDelayMs?: number;
  /** No single wait is longer than this, Retry-After included. */
  maxDelayMs?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<unknown>;
  random?: () => number;
}

const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

/** Seconds or an HTTP date, as RFC 9110 allows; null when absent or unreadable. */
export function parseRetryAfter(header: string | null, now: number = Date.now()): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const at = Date.parse(header);
  return Number.isFinite(at) ? Math.max(0, at - now) : null;
}

/** The wait before retry number `attempt` (1 for the first retry). */
export function retryDelayMs(
  attempt: number,
  retryAfterMs: number | null,
  { baseDelayMs = 1000, maxDelayMs = 60_000, random = Math.random }: RetryOptions = {},
): number {
  if (retryAfterMs != null) return Math.min(retryAfterMs, maxDelayMs);
  return Math.floor(random() * Math.min(maxDelayMs, baseDelayMs * 2 ** attempt));
}

/**
 * `fetch` with a per-attempt timeout and retries on transient failures.
 * Returns the last response, whatever its status, so callers still check `ok`;
 * throws only when the last attempt failed without a response.
 */
export async function fetchWithRetry(url: string, init: RequestInit = {}, options: RetryOptions = {}): Promise<Response> {
  const {
    attempts = 5,
    timeoutMs = 30_000,
    fetchImpl = fetch,
    sleep = defaultSleep,
  } = options;
  for (let attempt = 1; ; attempt++) {
    let res: Response | null = null;
    let error: unknown = null;
    try {
      res = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      error = err;
    }
    const retryable = res ? RETRYABLE_STATUS.has(res.status) : true;
    if (!retryable || attempt >= attempts) {
      if (res) return res;
      throw error;
    }
    const wait = retryDelayMs(attempt, res ? parseRetryAfter(res.headers.get("retry-after")) : null, options);
    const why = res ? `HTTP ${res.status}` : error instanceof Error ? error.name : "network error";
    console.warn(`${init.method ?? "GET"} ${url}: ${why}, retry ${attempt} of ${attempts - 1} in ${wait} ms`);
    await sleep(wait);
  }
}
