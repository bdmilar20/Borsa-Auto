
import { sleep as defaultSleep } from "./timers.ts";

export interface RetryOptions {
  attempts?: number;
  timeoutMs?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<unknown>;
  random?: () => number;
}

const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

export function parseRetryAfter(header: string | null, now: number = Date.now()): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const at = Date.parse(header);
  return Number.isFinite(at) ? Math.max(0, at - now) : null;
}

export function retryDelayMs(
  attempt: number,
  retryAfterMs: number | null,
  { baseDelayMs = 1000, maxDelayMs = 60_000, random = Math.random }: RetryOptions = {},
): number {
  if (retryAfterMs != null) return Math.min(retryAfterMs, maxDelayMs);
  return Math.floor(random() * Math.min(maxDelayMs, baseDelayMs * 2 ** attempt));
}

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
