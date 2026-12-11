import { test as base, expect, type Page, type Route } from "@playwright/test";

/**
 * A hermetic signed-in app as a Playwright fixture.
 *
 * Every Supabase REST and auth call is answered here, so specs need no network
 * and no credentials (playwright.config.ts points the client at a dummy host).
 * Specs choose their own data with `test.use({ data: { models, sales } })`, so
 * the numbers they assert are the numbers they wrote, never mock data. (One
 * object rather than two array options: `test.use` reads a bare array as a
 * `[value, fixtureOptions]` tuple.)
 *
 * `tests/smoke.spec.ts` predates this file and keeps its own inline stubs.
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
  mileage: number | null;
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

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "access-control-expose-headers": "content-range",
};

const rows = (data: object[]) => (route: Route) => {
  const method = route.request().method();
  if (method === "OPTIONS") return route.fulfill({ status: 200, headers: cors });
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

const user = {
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
  b64url({ sub: user.id, aal: "aal1", amr: [{ method: "otp", timestamp: 0 }], exp: 4102444800 }),
  "sig",
].join(".");

async function stubBackend(page: Page, models: ModelStatsRow[], sales: SaleRow[]) {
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
  for (const table of ["user_preferences", "user_watchlists", "user_garage"]) {
    await page.route(`**/rest/v1/${table}**`, missingTable);
  }
  // No MFA factors, so no second sign-in step.
  await page.route("**/auth/v1/user**", (route) =>
    route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ ...user, factors: [] }) }),
  );
}

async function signInOnboarded(page: Page) {
  const session = {
    access_token: accessToken,
    refresh_token: "fixture-refresh-token",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 24 * 3600,
    user,
  };
  // Init scripts rerun on every navigation and reload; write only what is missing
  // so state a test creates (a tracked model) survives a reload.
  await page.addInitScript((s) => {
    window.localStorage.setItem("sb-supabase-auth-token", JSON.stringify(s));
    const prefs = JSON.parse(window.localStorage.getItem("borsa.prefs.v1") ?? "{}");
    window.localStorage.setItem("borsa.prefs.v1", JSON.stringify({ ...prefs, onboardedAt: prefs.onboardedAt ?? "2026-01-01T00:00:00Z" }));
  }, session);
}

export interface BackendData {
  /** Rows of `model_price_stats`. */
  models: ModelStatsRow[];
  /** Rows of `auctions`, answered to every sales query. */
  sales: SaleRow[];
}

export const test = base.extend<{ data: BackendData }>({
  data: [{ models: [], sales: [] }, { option: true }],
  // Playwright calls this argument `use`; renamed so the React hooks lint rule leaves it alone.
  page: async ({ page, data }, provide) => {
    await stubBackend(page, data.models, data.sales);
    await signInOnboarded(page);
    await provide(page);
  },
});

export { expect };
