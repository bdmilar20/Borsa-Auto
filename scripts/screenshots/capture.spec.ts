/// <reference lib="dom" />
/**
 * README and landing screenshots, captured from the local app reading production data.
 *
 *   npx playwright test -c scripts/screenshots/capture.config.ts
 *
 * Needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env (the dev server reads
 * them). Signed-in pages get a stub session; every data request is re-sent with the
 * public anon key, so nothing user-specific is read and nothing is written.
 * PNGs land in scripts/screenshots/out/ (gitignored). Convert to WebP at quality 82,
 * e.g. `cwebp -q 82 in.png -o out.webp`, into docs/images/ and public/landing/ (product-preview
 * becomes public/landing/dashboard.webp; the others are copies of the README images).
 * If the dashboard layout moves, update the crop boxes in
 * src/landing/components/Product.tsx from the BOXES line this prints.
 */
import { test, type Page } from "@playwright/test";

import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(new URL("../../.env", import.meta.url), "utf8")
    .split("\n")
    .map((line) => line.match(/^\s*([A-Z_]+)\s*=\s*"?([^"]*)"?\s*$/))
    .filter((m): m is RegExpMatchArray => m !== null)
    .map((m) => [m[1], m[2]]),
);
const KEY = env.VITE_SUPABASE_ANON_KEY;
const REF = new URL(env.VITE_SUPABASE_URL).hostname.split(".")[0];
const OUT = "scripts/screenshots/out";
const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const user = { id: "00000000-0000-0000-0000-000000000001", aud: "authenticated", role: "authenticated", email: "driver@example.com", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const token = [b64url({ alg: "HS256", typ: "JWT" }), b64url({ sub: user.id, aal: "aal1", amr: [{ method: "otp", timestamp: 0 }], exp: 4102444800 }), "sig"].join(".");
const session = { access_token: token, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4102444800, user };

async function setup(page: Page, signedIn: boolean) {
  await page.addInitScript(([k, s, si]) => {
    const p = JSON.parse(localStorage.getItem("borsa.prefs.v1") ?? "{}");
    localStorage.setItem("borsa.prefs.v1", JSON.stringify({ ...p, onboardedAt: "2026-01-01T00:00:00Z" }));
    if (si) localStorage.setItem(k as string, JSON.stringify(s));
  }, [`sb-${REF}-auth-token`, session, signedIn] as const);
  // Data reads go out with the public anon key; the stub session never reaches Supabase.
  await page.route("**/rest/v1/**", (route) => {
    const headers = { ...route.request().headers(), authorization: `Bearer ${KEY}` };
    return route.continue({ headers });
  });
  // The user_* tables are closed to the anon key; show them empty, as for a new account.
  await page.route("**/rest/v1/user_*", (route) => route.fulfill({ json: [] }));
  await page.route("**/auth/v1/user**", (route) => route.fulfill({ json: user }));
  await page.route("**/auth/v1/factors**", (route) => route.fulfill({ json: [] }));
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => {
    const main = document.querySelector("main") ?? document.body;
    const busy = main.querySelectorAll(".animate-pulse, [aria-busy='true']").length;
    const loading = /Loading/.test(main.innerText);
    const imgs = Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0);
    return !busy && !loading && imgs;
  }, null, { timeout: 90_000, polling: 500 });
  await page.waitForTimeout(1500);
}

test("dashboard", async ({ page }) => {
  await setup(page, true);
  await page.goto("/dashboard");
  // Vite may reload the page once while it optimizes dependencies on a cold start.
  await page.locator('[data-panel="movers"]').waitFor({ timeout: 60_000 });
  await settle(page);
  await page.locator('[data-panel="movers"]').waitFor();
  await page.screenshot({ path: `${OUT}/dashboard.png` });
  await page.screenshot({ path: `${OUT}/product-preview.png`, clip: { x: 0, y: 0, width: 1440, height: 1120 }, fullPage: true });
  const boxes = await page.evaluate(() => Object.fromEntries(["index", "watchlist", "movers"].map((k) => {
    const panel = document.querySelector(`[data-panel="${k}"]`);
    if (!panel) throw new Error(`Panel is missing: ${k}`);
    const r = panel.getBoundingClientRect();
    return [k, [r.x, r.y + window.scrollY, r.width, r.height].map((v) => Math.round(v * 1.5))];
  })));
  console.log("BOXES", JSON.stringify(boxes));
});

test("car page", async ({ page }) => {
  await setup(page, true);
  await page.goto("/car/porsche/996-911");
  await settle(page);
  await page.screenshot({ path: `${OUT}/car-page.png` });
});

test("research brief", async ({ page }) => {
  await setup(page, true);
  await page.goto("/research/make/porsche");
  await settle(page);
  await page.screenshot({ path: `${OUT}/research-brief.png` });
});

test("data quality", async ({ page }) => {
  await setup(page, true);
  await page.goto("/data");
  await settle(page);
  await page.screenshot({ path: `${OUT}/data-quality.png` });
});
