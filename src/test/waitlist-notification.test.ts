// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { POST } from "../../api/waitlist-notification";

const id = "85825054-3e9c-4aca-963a-fd48f7d77dc9";
const providerId = "9cf7c42d-bd09-4971-8735-94cd9fb5f02f";
const event = {
  type: "INSERT", schema: "public", table: "waitlist",
  record: {
    id, created_at: "2026-10-06T12:00:00+00:00", name: "Test <script>",
    email: "owner@example.com", role: "collector", company: null,
    holdings: "two_to_five", interests: ["research_to_buy"], marques: null,
    comments: "Test response only.",
  },
};
const fetchMock = vi.fn();
const request = (body = JSON.stringify(event), secret = "test-secret", ageSeconds = 0) => {
  const timestamp = String(Math.floor(Date.now() / 1000) - ageSeconds);
  return new Request("https://www.borsaauto.com/api/waitlist-notification", {
    method: "POST", headers: {
      "Content-Type": "application/json", "x-waitlist-timestamp": timestamp,
      "x-waitlist-signature": createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex"),
    }, body,
  });
};

beforeEach(() => {
  vi.stubEnv("WAITLIST_WEBHOOK_SECRET", "test-secret");
  vi.stubEnv("RESEND_API_KEY", "test-api-key");
  vi.stubEnv("WAITLIST_NOTIFY_TO", "owner@example.com");
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); fetchMock.mockReset(); });

describe("waitlist notifications", () => {
  it("rejects browser/forged requests before contacting Resend", async () => {
    expect((await POST(request(undefined, ""))).status).toBe(401);
    expect((await POST(request(undefined, "wrong-secret"))).status).toBe(401);
    expect((await POST(request(undefined, "test-secret", 600))).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("fails closed when configuration is missing", async () => {
    vi.stubEnv("WAITLIST_WEBHOOK_SECRET", "");
    expect((await POST(request())).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("fails closed when no recipient is configured", async () => {
    vi.stubEnv("WAITLIST_NOTIFY_TO", "");
    expect((await POST(request())).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("rejects malformed, oversized, or unrelated events", async () => {
    for (const body of ["{", "{}", JSON.stringify({ ...event, table: "auctions" })]) {
      expect((await POST(request(body))).status).toBe(400);
    }
    expect((await POST(request("x".repeat(32_769)))).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("sends all answers to the fixed owner with a stable idempotency key", async () => {
    fetchMock.mockImplementation(async () => Response.json({ id: providerId }));
    const input = JSON.stringify({ ...event, to: ["attacker@example.com"] });
    expect(await (await POST(request(input))).json()).toEqual({ ok: true, id: providerId });
    await POST(request(input));
    for (const [url, options] of fetchMock.mock.calls) {
      expect(url).toBe("https://api.resend.com/emails");
      expect(options.headers["Idempotency-Key"]).toBe(`waitlist/${id}`);
      const email = JSON.parse(options.body);
      expect(email.to).toEqual(["owner@example.com"]);
      expect(email.from).toBe("Borsa Auto <notifications@borsaauto.com>");
      expect(email.reply_to).toBe(event.record.email);
      expect(email.text).toContain("Test <script>");
      expect(email.text).toContain(event.record.comments);
      expect(email.text).toContain(id);
      expect(email.html).toBeUndefined();
    }
  });
  it.each([429, 500, 503])("keeps HTTP %s failures retryable", async (status) => {
    fetchMock.mockResolvedValue(new Response("provider error", { status }));
    expect((await POST(request())).status).toBe(503);
  });
  it("marks a domain/configuration rejection as permanent", async () => {
    fetchMock.mockResolvedValue(new Response("not verified", { status: 403 }));
    expect((await POST(request())).status).toBe(422);
  });
  it("retries network failures without exposing provider errors", async () => {
    fetchMock.mockRejectedValue(new Error("private provider details"));
    const result = await POST(request());
    expect(result.status).toBe(503);
    expect(await result.text()).not.toContain("private provider details");
  });
});
