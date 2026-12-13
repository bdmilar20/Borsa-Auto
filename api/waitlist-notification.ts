import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

// Only Supabase's private outbox calls this route. A saved INSERT authorizes
// each notification; browsers never get the webhook secret or email API key.
const notification = z.object({
  type: z.literal("INSERT"),
  schema: z.literal("public"),
  table: z.literal("waitlist"),
  record: z.object({
    id: z.string().uuid(),
    created_at: z.string().datetime({ offset: true }),
    name: z.string().min(1).max(240),
    email: z.string().email().max(254),
    role: z.string().max(120).nullable(),
    company: z.string().max(240).nullable(),
    holdings: z.string().max(120).nullable(),
    interests: z.array(z.string().max(120)).max(6).nullable(),
    marques: z.string().max(800).nullable(),
    comments: z.string().max(4000).nullable(),
  }),
});

const label = (value: string | null) => value?.replaceAll("_", " ") || "Not provided";

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.WAITLIST_WEBHOOK_SECRET;
  const apiKey = process.env.RESEND_API_KEY;
  // The owner's inbox comes from the environment so no personal address is in the repo.
  const notifyTo = process.env.WAITLIST_NOTIFY_TO;
  if (!secret || !apiKey || !notifyTo) {
    return Response.json({ error: "Notifications are not configured." }, { status: 503 });
  }

  const timestamp = request.headers.get("x-waitlist-timestamp") || "";
  const signature = request.headers.get("x-waitlist-signature") || "";
  if (!/^\d{10}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(signature)
    || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const body = await request.text();
  if (Buffer.byteLength(body) > 32_768) {
    return Response.json({ error: "Payload too large." }, { status: 413 });
  }
  const expected = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest();
  if (!timingSafeEqual(Buffer.from(signature, "hex"), expected)) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  let parsed: ReturnType<typeof notification.safeParse>;
  try {
    parsed = notification.safeParse(JSON.parse(body));
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }
  if (!parsed.success) {
    return Response.json({ error: "Invalid waitlist event." }, { status: 400 });
  }

  const record = parsed.data.record;
  // Plain text keeps visitor-supplied content out of HTML and email headers.
  const text = [
    "A new interest form response was saved to Borsa Auto.",
    `Name: ${record.name}`,
    `Email: ${record.email}`,
    `Role: ${label(record.role)}`,
    `Business: ${record.company || "Not provided"}`,
    `Cars owned / managed: ${label(record.holdings)}`,
    `Interests: ${record.interests?.map(label).join(", ") || "Not provided"}`,
    `Marques / models: ${record.marques || "Not provided"}`,
    `What would make Borsa Auto useful:\n${record.comments || "Not provided"}`,
    `Submitted: ${record.created_at}`,
    `Response ID: ${record.id}`,
  ].join("\n\n");

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `waitlist/${record.id}`,
      },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        from: "Borsa Auto <notifications@borsaauto.com>",
        to: [notifyTo],
        reply_to: record.email,
        subject: "New Borsa Auto access request",
        text,
      }),
    });

    if (!response.ok) {
      console.error("Waitlist notification rejected", { id: record.id, status: response.status });
      const retryable = response.status === 429 || response.status === 409 || response.status >= 500;
      return Response.json({ error: "Email provider rejected notification." }, { status: retryable ? 503 : 422 });
    }

    const result = await response.json();
    if (typeof result.id !== "string" || !z.string().uuid().safeParse(result.id).success) {
      throw new Error("Invalid provider response");
    }
    return Response.json({ ok: true, id: result.id });
  } catch {
    console.error("Waitlist notification request failed", { id: record.id });
    return Response.json({ error: "Email provider unavailable." }, { status: 503 });
  }
}
