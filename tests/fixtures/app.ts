import { test as base, expect, type Page, type Route } from "@playwright/test";

/**
 * A hermetic signed-in app as a Playwright fixture.
 *
 * Every Supabase REST and auth call is answered here, so specs need no network
 * and no credentials (playwright.config.ts points the client at a dummy host).
 * Specs choose their own data with `test.use({ data: { models, sales, tables } })`,
 * so the numbers they assert are the numbers they wrote, never mock data. (One
 * object rather than several array options: `test.use` reads a bare array as a
 * `[value, fixtureOptions]` tuple.) `test.use({ auth })` picks who is at the
 * keyboard: signed out, signed in before onboarding, or onboarded (the default).
 */

export interface ModelStatsRow {
  slug: string;
  make: string;
  model: string;
  year_min: number;
  year_max: number;
  sales_total: number;
  sales_12m: number;
  last_sale_date: string;
  first_month: string;
  monthly_median: (number | null)[];
  monthly_count?: number[];
  parent_slug?: string | null;
}

export interface SaleRow {
  id: number;
  title: string;
  year: number;
  make: string;
  model: string;
  sold_price_usd: number;
  sold_date: string;
  outcome: "sold" | "bid_to";
  mileage?: number | null;
  url: string | null;
}

/** YYYY-MM-DD, `days` before the test runs. */
export const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

/** First day of the month `back` months before this one, as YYYY-MM-DD. */
export const monthStart = (back: number) => {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - back);
  return d.toISOString().slice(0, 10);
};

export const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "access-control-expose-headers": "content-range",
};

/**
 * PostgREST's `col=eq.value` filters, applied to the fields these rows carry, so a
 * one-row read (`slug=eq.…`) finds only its row. A filter on a column the fixture
 * rows do not model (`model_slug` on sales) is ignored, as before.
 */
const applyEq = (data: object[], url: string) => {
  let out = data;
  for (const [key, value] of new URL(url).searchParams) {
    if (!value.startsWith("eq.")) continue;
    out = out.filter((r) => !(key in r) || String((r as Record<string, unknown>)[key]) === value.slice(3));
  }
  return out;
};

const rows = (all: object[]) => (route: Route) => {
  const method = route.request().method();
  if (method === "OPTIONS") return route.fulfill({ status: 200, headers: cors });
  const data = applyEq(all, route.request().url());
  return route.fulfill({
    status: 200,
    headers: { ...cors, "content-type": "application/json", "content-range": `0-${data.length - 1}/${data.length}` },
    body: method === "HEAD" ? "" : JSON.stringify(data),
  });
};

/** How PostgREST answers for a table that is not migrated: the app falls back to localStorage. */
const missingTable = (route: Route) =>
  route.request().method() === "OPTIONS"
    ? route.fulfill({ status: 200, headers: cors })
    : route.fulfill({
        status: 404,
        headers: { ...cors, "content-type": "application/json" },
        body: JSON.stringify({ code: "PGRST205", message: "Could not find the table in the schema cache" }),
      });

export const fixtureUser = {
  id: "00000000-0000-0000-0000-000000000002",
  aud: "authenticated",
  role: "authenticated",
  email: "fixture@example.com",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};

// supabase-js reads the token's claims for the MFA level, so it must be JWT-shaped.
// The signature is never checked client-side.
const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const accessToken = [
  b64url({ alg: "HS256", typ: "JWT" }),
  b64url({ sub: fixtureUser.id, aal: "aal1", amr: [{ method: "otp", timestamp: 0 }], exp: 4102444800 }),
  "sig",
].join(".");

/** A signed-in session, as supabase-js stores it; `expires_at` is far enough out that no refresh runs. */
export const fixtureSession = {
  access_token: accessToken,
  refresh_token: "fixture-refresh-token",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 24 * 3600,
  user: fixtureUser,
};

/** A 1x1 PNG, served for licensed model photos so no test reaches Wikimedia. */
const onePixelPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

async function stubBackend(page: Page, { models, sales, tables = {} }: BackendData) {
  await page.route("**/rest/v1/model_price_stats**", rows(models));
  await page.route("**/rest/v1/auctions**", rows(sales));
  for (const table of [
    "collector_car_index",
    "collector_index_segments",
    "live_auctions",
    "price_model_terms",
    "model_price_drivers",
    "model_photos",
  ]) {
    await page.route(`**/rest/v1/${table}**`, rows([]));
  }
  // Registered after the defaults, so a spec's own rows win.
  for (const [path, data] of Object.entries(tables)) {
    await page.route(`**/rest/v1/${path}**`, rows(data));
  }
  await page.route("https://upload.wikimedia.org/**", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: onePixelPng }),
  );
  for (const table of ["user_preferences", "user_watchlists", "user_garage"]) {
    await page.route(`**/rest/v1/${table}**`, missingTable);
  }
  // No MFA factors, so no second sign-in step.
  await page.route("**/auth/v1/user**", (route) =>
    route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ ...fixtureUser, factors: [] }) }),
  );
}

async function signIn(page: Page) {
  await page.addInitScript((session) => {
    window.localStorage.setItem("sb-supabase-auth-token", JSON.stringify(session));
  }, fixtureSession);
}

/**
 * Marks the user as through onboarding. Init scripts rerun on every navigation
 * and reload, so this merges rather than overwrites: a preference a test sets
 * (or a tracked model) survives a reload.
 */
export async function markOnboarded(page: Page) {
  await page.addInitScript(() => {
    let prefs: Record<string, unknown> = {};
    try {
      prefs = JSON.parse(window.localStorage.getItem("borsa.prefs.v1") ?? "{}");
    } catch {
      prefs = {};
    }
    window.localStorage.setItem(
      "borsa.prefs.v1",
      JSON.stringify({ ...prefs, onboardedAt: prefs.onboardedAt ?? "2026-01-01T00:00:00Z" }),
    );
  });
}

export interface BackendData {
  /** Rows of `model_price_stats`. */
  models: ModelStatsRow[];
  /** Rows of `auctions`, answered to every sales query. */
  sales: SaleRow[];
  /** Rows for any other REST path (`collector_car_index`, `rpc/data_freshness`, ...). Unlisted public tables answer empty. */
  tables?: Record<string, object[]>;
}

/** Who is at the keyboard. */
export type AuthState = "signedOut" | "signedIn" | "onboarded";

export const test = base.extend<{ data: BackendData; auth: AuthState }>({
  data: [{ models: [], sales: [] }, { option: true }],
  auth: ["onboarded", { option: true }],
  // Playwright calls this argument `use`; renamed so the React hooks lint rule leaves it alone.
  page: async ({ page, data, auth }, provide) => {
    await stubBackend(page, data);
    if (auth !== "signedOut") await signIn(page);
    if (auth === "onboarded") await markOnboarded(page);
    await provide(page);
  },
});

export { expect };
