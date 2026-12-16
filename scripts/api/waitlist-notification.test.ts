// @vitest-environment node
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../api/waitlist-notification";

/**
 * The waitlist webhook (`api/waitlist-notification.ts`): HMAC and freshness
 * check, payload validation, then one email through Resend. Lives outside `api/`
 * because Vercel deploys every file there as a function.
 */

const SECRET = "test-webhook-secret";
const RESEND_ID = "4ef9a417-02e9-4d39-ad75-9611e0fcc33c";

const record = {
  id: "0b6b6c7e-3f1a-4c2d-9a8b-1f2e3d4c5b6a",
  // As Postgres serialises timestamptz in a webhook payload: microseconds, +00:00.
  created_at: "2026-12-11T12:34:56.123456+00:00",
  name: "Ada Lovelace",
  email: "ada@example.com",
  role: "private_collector",
  company: null,
  holdings: "2_5",
  interests: ["price_history", "market_index"],
  marques: "Porsche 911",
  comments: null,
};

const event = (overrides: Record<string, unknown> = {}, recordOverrides: Record<string, unknown> = {}) =>
  JSON.stringify({ type: "INSERT", schema: "public", table: "waitlist", record: { ...record, ...recordOverrides }, ...overrides });

const sign = (body: string, timestamp: string, secret = SECRET) =>
  createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");

const request = (body: string, { timestamp = String(Math.floor(Date.now() / 1000)), signature }: { timestamp?: string; signature?: string } = {}) =>
  new Request("https://borsaauto.com/api/waitlist-notification", {
    method: "POST",
    headers: { "x-waitlist-timestamp": timestamp, "x-waitlist-signature": signature ?? sign(body, timestamp) },
    body,
  });

const resend = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

beforeEach(() => {
  vi.stubEnv("WAITLIST_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("WAITLIST_NOTIFY_TO", "owner@example.com");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("waitlist notification webhook", () => {
  it("sends one plain-text email for a signed, valid insert", async () => {
    const fetch = resend(200, { id: RESEND_ID });
    vi.stubGlobal("fetch", fetch);

    const res = await POST(request(event()));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, id: RESEND_ID });

    expect(fetch).toHaveBeenCalledTimes(1);
    const call = fetch.mock.calls[0];
    if (!call) throw new Error("Expected Resend fetch call");
    const [url, init] = call;
    if (!init) throw new Error("Expected Resend fetch init");
    expect(url).toBe("https://api.resend.com/emails");
    expect(new Headers(init.headers).get("Idempotency-Key")).toBe(`waitlist/${record.id}`);
    if (typeof init.body !== "string") throw new Error("Expected Resend request body");
    const sent = JSON.parse(init.body);
    expect(sent.reply_to).toBe("ada@example.com");
    expect(sent.text).toContain("Role: private collector");
    expect(sent.text).toContain("Interests: price history, market index");
    expect(sent.text).toContain("Business: Not provided");
  });

  it("is unavailable until both secrets are configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    expect((await POST(request(event()))).status).toBe(503);
  });

  it.each([
    ["a signature from another secret", (b: string, t: string) => ({ timestamp: t, signature: sign(b, t, "wrong") })],
    ["a malformed signature", (_b: string, t: string) => ({ timestamp: t, signature: "zz" })],
    ["a malformed timestamp", (b: string) => ({ timestamp: "12345", signature: sign(b, "12345") })],
    ["a timestamp over five minutes old", (b: string, t: string) => {
      const old = String(Number(t) - 301);
      return { timestamp: old, signature: sign(b, old) };
    }],
  ])("rejects %s", async (_name, headers) => {
    vi.stubGlobal("fetch", resend(200, { id: RESEND_ID }));
    const body = event();
    const res = await POST(request(body, headers(body, String(Math.floor(Date.now() / 1000)))));
    expect(res.status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects a body that was changed after signing", async () => {
    const t = String(Math.floor(Date.now() / 1000));
    const signed = sign(event(), t);
    const res = await POST(request(event({}, { email: "mallory@example.com" }), { timestamp: t, signature: signed }));
    expect(res.status).toBe(401);
  });

  it("rejects signed JSON that does not parse", async () => {
    expect((await POST(request("{not json"))).status).toBe(400);
  });

  it.each([
    ["another table", { table: "auctions" }, {}],
    ["an update", { type: "UPDATE" }, {}],
    ["an invalid email", {}, { email: "not-an-email" }],
    ["a non-UUID id", {}, { id: "42" }],
    ["a timestamp without an offset", {}, { created_at: "2026-12-11T12:34:56" }],
    ["an empty name", {}, { name: "" }],
    ["more than six interests", {}, { interests: ["a", "b", "c", "d", "e", "f", "g"] }],
    ["an over-long comment", {}, { comments: "x".repeat(4001) }],
  ])("rejects %s", async (_name, overrides, recordOverrides) => {
    const fetch = resend(200, { id: RESEND_ID });
    vi.stubGlobal("fetch", fetch);
    const res = await POST(request(event(overrides, recordOverrides)));
    expect(res.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("accepts the offset forms Postgres and clients send", async () => {
    vi.stubGlobal("fetch", resend(200, { id: RESEND_ID }));
    for (const created_at of ["2026-12-11T12:34:56Z", "2026-12-11T12:34:56.1+02:00", "2026-12-11T12:34:56.123456+00:00"]) {
      expect((await POST(request(event({}, { created_at })))).status).toBe(200);
    }
  });

  it("asks the outbox to retry when the provider is rate-limited or down", async () => {
    vi.stubGlobal("fetch", resend(429, { message: "slow down" }));
    expect((await POST(request(event()))).status).toBe(503);
    vi.stubGlobal("fetch", resend(500, {}));
    expect((await POST(request(event()))).status).toBe(503);
  });

  it("does not retry a request the provider refused outright", async () => {
    vi.stubGlobal("fetch", resend(422, { message: "invalid from" }));
    expect((await POST(request(event()))).status).toBe(422);
  });

  it("treats a provider reply without a UUID id as a failure", async () => {
    vi.stubGlobal("fetch", resend(200, { id: "not-a-uuid" }));
    expect((await POST(request(event()))).status).toBe(503);
  });
});
