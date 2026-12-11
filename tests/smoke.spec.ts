import { test, expect, Page, Route } from "@playwright/test";

// Smoke tests are hermetic: the dev server runs with dummy Supabase env vars
// (see playwright.config.ts) and every Supabase REST call is stubbed here, so
// no credentials or network access are needed.

// The auctions query filters sold_date to the last 90 days by default, so the
// stub row's date must be recent.
const recentDate = new Date(Date.now() - 5 * 86_400_000)
  .toISOString()
  .slice(0, 10);

const stubAuctionRow = {
  id: 1,
  make: "Porsche",
  model: "911 SC",
  year: 1981,
  title: "1981 Porsche 911 SC Coupe",
  sold_price: 85000,
  sold_price_usd: 85000,
  outcome: "sold",
  sold_date: recentDate,
  bid_count: 42,
  has_reserve: false,
  photo_url: null,
  url: "https://example.com/listing",
  condition_notes: null,
};

// One model in `model_price_stats`: 60 monthly medians from $60k up to $90k,
// with a gap the client must carry forward. Enough sales to rank as a mover.
const firstMonth = new Date();
firstMonth.setUTCDate(1);
firstMonth.setUTCMonth(firstMonth.getUTCMonth() - 59);

const stubModelRow = {
  slug: "porsche/911-sc",
  make: "Porsche",
  model: "911 SC",
  year_min: 1978,
  year_max: 1983,
  sales_total: 240,
  sales_12m: 48,
  last_sale_date: recentDate,
  first_month: firstMonth.toISOString().slice(0, 10),
  monthly_median: Array.from({ length: 60 }, (_, i) =>
    i === 30 ? null : 60000 + i * 500,
  ),
};

// Three months of the headline index; the last is the current, provisional month.
const indexMonth = (back: number) => {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - back);
  return d.toISOString().slice(0, 10);
};
const stubIndexRows = [
  {
    month_start: indexMonth(2),
    level: "100.00",
    constituents: 12,
    window_sales: 140,
    max_weight_share: "0.1",
    published: true,
    provisional: false,
  },
  {
    month_start: indexMonth(1),
    level: "104.00",
    constituents: 14,
    window_sales: 150,
    max_weight_share: "0.1",
    published: true,
    provisional: false,
  },
  {
    month_start: indexMonth(0),
    level: "110.50",
    constituents: 11,
    window_sales: 90,
    max_weight_share: "0.1",
    published: true,
    provisional: true,
  },
];

/**
 * The index family. Two segments are enough to prove the panel renders rows and
 * charts the selected one; `Market` is included because the panel must leave it
 * out (the headline panel already draws it).
 */
const stubSegmentRows = ["Market", "German", "Blue Chip"].flatMap((segment) =>
  stubIndexRows.map((row, i) => ({
    segment,
    month_start: row.month_start,
    level: (Number(row.level) + (segment === "German" ? 2 : 0) + i).toFixed(2),
    constituents: row.constituents,
    window_sales: row.window_sales,
    published: true,
    provisional: row.provisional,
  })),
);

/**
 * Two running auctions: one closing inside the hour and one tomorrow, so the
 * LIVE grid and the 24-hour ENDING SOON list each have something to show. Times
 * are relative to the run, because the page filters on "now".
 */
const stubLiveAuctions = [
  {
    bat_listing_id: 991,
    url: "https://bringatrailer.com/listing/1975-pontiac-firebird-19/",
    title: "1975 Pontiac Firebird Trans Am",
    year: 1975,
    make: "Pontiac",
    current_bid: 30750,
    currency: "USD",
    no_reserve: true,
    ends_at: new Date(Date.now() + 45 * 60_000).toISOString(),
    thumbnail_url: null,
    country_code: "US",
    excerpt: null,
    fetched_at: new Date(Date.now() - 20 * 60_000).toISOString(),
  },
  {
    bat_listing_id: 992,
    url: "https://bringatrailer.com/listing/1991-mercedes-benz-560sec-97/",
    title: "1991 Mercedes-Benz 560SEC",
    year: 1991,
    make: "Mercedes-Benz",
    current_bid: 26000,
    currency: "USD",
    no_reserve: false,
    ends_at: new Date(Date.now() + 40 * 3_600_000).toISOString(),
    thumbnail_url: null,
    country_code: "US",
    excerpt: null,
    fetched_at: new Date(Date.now() - 20 * 60_000).toISOString(),
  },
];

// The price model: production's weights, and one model's mileage and mix.
// Foreign spec never occurs on the stub model, so its control must not appear.
const stubPriceTerms = [
  { term: "manual", coef: 0.0854, se: 0.0035, n: 44951 },
  { term: "no_reserve", coef: -0.3143, se: 0.0027, n: 75299 },
  { term: "one_owner", coef: -0.0458, se: 0.0059, n: 6531 },
  { term: "long_owned", coef: -0.1184, se: 0.0073, n: 4388 },
  { term: "foreign_spec", coef: 0.0381, se: 0.0117, n: 1869 },
  { term: "model_year", coef: 0.0137, se: 0.0003, n: 178952 },
  { term: "mileage", coef: -0.19, se: 0.0014, n: 68649 },
];
const stubDrivers = [
  {
    slug: "porsche/911-sc",
    n_sales: 240,
    n_miles: 120,
    ref_miles: 60000,
    mileage_raw: -0.2,
    mileage_elasticity: -0.2,
    share_manual: 0.9,
    share_one_owner: 0.05,
    share_long_owned: 0.04,
    share_no_reserve: 0.3,
    share_foreign_spec: 0,
    mean_year: 1980.5,
  },
];

// The 911 SC's curated photo: a Commons thumbnail, answered below with a 1px PNG.
const stubPhotoRows = [
  {
    slug: "porsche/911-sc",
    image_url:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Porsche_911_SC.jpg/960px-Porsche_911_SC.jpg",
    file_page_url: "https://commons.wikimedia.org/wiki/File:Porsche_911_SC.jpg",
    author: "Test Author",
    licence: "CC BY-SA 4.0",
    licence_url: "https://creativecommons.org/licenses/by-sa/4.0",
    depicts: "1981 Porsche 911 SC",
  },
];
const onePixelPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

// Research briefs: Porsche and the market, with the last complete month as the
// brief's month. Rows come back for every query regardless of filters, so the
// client must pick out its own scope.
const lastMonth = indexMonth(1);
const statsRow = (over: object) => ({
  period: "month",
  period_start: lastMonth,
  period_end: lastMonth,
  kind: "make",
  key: "Porsche",
  sold: 340,
  bid_to: 85,
  median_price: 61000,
  sold_usd: 30_000_000,
  models: 60,
  ...over,
});
const stubResearchStats = [
  statsRow({ period: "ttm", period_start: indexMonth(12), sold: 4085, bid_to: 1046, median_price: 60000, sold_usd: 426_975_571, models: 187 }),
  statsRow({ period: "prior_ttm", period_start: indexMonth(24), period_end: indexMonth(13), sold: 3609, bid_to: 734, median_price: 53500 }),
  statsRow({ period_start: indexMonth(2), period_end: indexMonth(2), sold: 320 }),
  statsRow({}),
  statsRow({ period: "ttm", period_start: indexMonth(12), kind: "market", key: "all", sold: 33015, bid_to: 7479, median_price: 25000, sold_usd: 1_799_524_165, models: 2079 }),
  statsRow({ period: "prior_ttm", period_start: indexMonth(24), period_end: indexMonth(13), kind: "market", key: "all", sold: 29553, bid_to: 6208, median_price: 23333 }),
  statsRow({ kind: "market", key: "all", sold: 3189, bid_to: 958, median_price: 24000, sold_usd: 168_658_085, models: 1078 }),
  statsRow({ period_start: indexMonth(13), period_end: indexMonth(13), kind: "market", key: "all", sold: 2599, bid_to: 525, median_price: 23000 }),
];
// Twenty-four months of a deep Porsche basket, so the brief may quote its index.
const stubMakeIndex = Array.from({ length: 24 }, (_, i) => ({
  make: "Porsche",
  month_start: indexMonth(24 - i),
  level: (120 + i * 0.5).toFixed(2),
  constituents: 40,
  window_sales: 600,
  published: true,
  provisional: false,
}));
const stubResearchTop = [
  {
    period: "ttm", period_start: indexMonth(12), kind: "make", key: "Porsche", rank: 1, id: 7,
    slug: "porsche/carrera-gt", make: "Porsche", model: "Carrera GT", year: 2005,
    title: "2005 Porsche Carrera GT", url: "https://example.com/carrera-gt", price: 4568000, sold_date: recentDate,
  },
];
const stubResearchBands = [
  { band: 2, sold: 900 },
  { band: 3, sold: 1000 },
];

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
};

// The data quality views: a funnel that sums to 1,000 results, one late source
// (live sync, three hours old on an hourly schedule) and passing self-checks.
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const stubFunnel = [
  ["reserve_not_met", 200],
  ["non_usd", 20],
  ["not_vehicle", 5],
  ["modified", 75],
  ["priced_other", 100],
  ["index", 600],
].map(([stage, n]) => ({ stage, n, priced_flag_disagrees: 0, reason_disagrees: 0 }));
const stubFreshness = [
  { source: "results_ingest", last_at: hoursAgo(5), expected_every: "1 day" },
  { source: "latest_result", last_at: "2026-12-09T00:00:00+00:00", expected_every: "2 days" },
  { source: "live_sync", last_at: hoursAgo(3), expected_every: "01:00:00" },
  { source: "index", last_at: hoursAgo(0.25), expected_every: "01:00:00" },
];
const stubDataQuality: Record<string, object[]> = {
  data_quality_funnel: stubFunnel,
  data_quality_by_year: [{ sale_year: 2026, results: 1000, sold: 800, priced: 700, indexed: 600 }],
  data_quality_by_make: [
    { make: "Porsche", results: 1000, sold: 800, priced: 700, rule_matched: 70, first_year: 2014, last_year: 2026 },
  ],
  data_quality_currencies: [{ currency: "EUR", n: 20 }],
  data_quality_metrics: [
    { key: "outlier:links_dropped", value: 3 },
    { key: "outlier:links_eligible", value: 400 },
    { key: "refreshed_at", value: Date.now() / 1000 },
  ],
  "rpc/data_freshness": stubFreshness,
  ingest_alerts: [
    {
      id: 1,
      job: "live",
      opened_at: hoursAgo(1),
      resolved_at: null,
      last_output_at: hoursAgo(3),
      dispatches: 1,
      last_dispatch_status: 204,
    },
  ],
};

async function stubSupabase(page: Page) {
  const fulfill =
    (rows: object[]) =>
    (route: Parameters<Parameters<Page["route"]>[1]>[0]) => {
      const method = route.request().method();
      if (method === "OPTIONS") {
        return route.fulfill({ status: 200, headers: corsHeaders });
      }
      return route.fulfill({
        status: 200,
        // Count queries (`head: true`) read the total from Content-Range.
        headers: {
          ...corsHeaders,
          "content-type": "application/json",
          "content-range": `0-${rows.length - 1}/${rows.length}`,
          "access-control-expose-headers": "content-range",
        },
        body: method === "HEAD" ? "" : JSON.stringify(rows),
      });
    };
  await page.route("**/rest/v1/auctions**", fulfill([stubAuctionRow]));
  await page.route("**/rest/v1/model_price_stats**", fulfill([stubModelRow]));
  await page.route("**/rest/v1/collector_car_index**", fulfill(stubIndexRows));
  await page.route("**/rest/v1/collector_index_segments**", fulfill(stubSegmentRows));
  await page.route("**/rest/v1/live_auctions**", fulfill(stubLiveAuctions));
  await page.route("**/rest/v1/price_model_terms**", fulfill(stubPriceTerms));
  await page.route("**/rest/v1/model_price_drivers**", fulfill(stubDrivers));
  await page.route("**/rest/v1/model_photos**", fulfill(stubPhotoRows));
  for (const [path, rows] of Object.entries(stubDataQuality)) {
    await page.route(`**/rest/v1/${path}**`, fulfill(rows));
  }
  await page.route("https://upload.wikimedia.org/**", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: onePixelPng }),
  );
  await page.route("**/rest/v1/research_stats**", fulfill(stubResearchStats));
  await page.route("**/rest/v1/research_make_index**", fulfill(stubMakeIndex));
  await page.route("**/rest/v1/research_top_sales**", fulfill(stubResearchTop));
  await page.route("**/rest/v1/research_price_bands**", fulfill(stubResearchBands));
  await page.route("**/rest/v1/research_scope_members**", fulfill([{ slug: "porsche/911-sc" }]));
  // The per-user tables are not migrated yet: answer like PostgREST does for a
  // missing table, so preferences, watchlists and the garage use localStorage.
  const missingTable = (route: Route) =>
    route.request().method() === "OPTIONS"
      ? route.fulfill({ status: 200, headers: corsHeaders })
      : route.fulfill({
          status: 404,
          headers: { ...corsHeaders, "content-type": "application/json" },
          body: JSON.stringify({ code: "PGRST205", message: "Could not find the table in the schema cache" }),
        });
  for (const table of ["user_preferences", "user_watchlists", "user_garage"]) {
    await page.route(`**/rest/v1/${table}**`, missingTable);
  }
}

// A signed-in session, written where supabase-js looks for it:
// `sb-<first label of the Supabase host>-auth-token`. The token is never
// verified client-side, and expires_at is far enough out that no refresh runs.
const stubUser = {
  id: "00000000-0000-0000-0000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: "driver@example.com",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};
// supabase-js decodes the access token's claims (for the MFA level), so it has
// to be JWT-shaped. The signature is never checked client-side.
const b64url = (o: object) =>
  Buffer.from(JSON.stringify(o)).toString("base64url");
const stubAccessToken = [
  b64url({ alg: "HS256", typ: "JWT" }),
  b64url({
    sub: "00000000-0000-0000-0000-000000000001",
    aal: "aal1",
    amr: [{ method: "otp", timestamp: 0 }],
    exp: 4102444800,
  }),
  "sig",
].join(".");
const stubSession = {
  access_token: stubAccessToken,
  refresh_token: "test-refresh-token",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 24 * 3600,
  user: stubUser,
};

// What GET /auth/v1/settings reports once the providers are switched on.
const authSettings = {
  external: { google: true, github: true, email: true },
};

async function signIn(page: Page) {
  await page.addInitScript((session) => {
    window.localStorage.setItem(
      "sb-supabase-auth-token",
      JSON.stringify(session),
    );
  }, stubSession);
}

/**
 * Open the command palette with its shortcut and return the search input.
 *
 * The shortcut listener lives in TopNav, which mounts only once RequireAuth has
 * the session, MFA level and preferences, so an early press reaches nobody (CI
 * failed this way). Retry, but only while no dialog is mounted: the shortcut
 * toggles, and a second press on a palette that is still opening would shut it.
 */
async function openPalette(page: Page, shortcut: "Meta+k" | "Control+k") {
  const dialog = page.getByRole("dialog");
  const input = dialog.getByPlaceholder(/search models/i);
  await expect(async () => {
    if ((await dialog.count()) === 0) await page.keyboard.press(shortcut);
    await expect(input).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  return input;
}

// Preferences as the app stores them without the migration. Most tests are
// about other pages, so their user has already been through onboarding.
async function markOnboarded(page: Page) {
  // Init scripts rerun on every reload, so merge rather than overwrite: tests that
  // change a preference and reload must keep it.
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

test.beforeEach(async ({ page }) => {
  await stubSupabase(page);
  // GET /auth/v1/user: no MFA factors, so no second step.
  await page.route("**/auth/v1/user**", (route) =>
    route.fulfill({
      status: 200,
      headers: corsHeaders,
      contentType: "application/json",
      body: JSON.stringify({ ...stubUser, factors: [] }),
    }),
  );
});

test.describe("signed out", () => {
  test("app routes redirect to sign-in, and an email code signs in", async ({
    page,
  }) => {
    const json = (body: object) => (route: Route) =>
      route.request().method() === "OPTIONS"
        ? route.fulfill({ status: 200, headers: corsHeaders })
        : route.fulfill({
            status: 200,
            headers: corsHeaders,
            contentType: "application/json",
            body: JSON.stringify(body),
          });
    await page.route("**/auth/v1/settings**", json(authSettings));
    await page.route("**/auth/v1/otp**", json({}));
    await page.route("**/auth/v1/verify**", json(stubSession));
    await markOnboarded(page);

    await page.goto("/car/porsche/911-sc");
    await expect(page).toHaveURL(/\/login\?next=%2Fcar%2Fporsche%2F911-sc$/);
    await expect(
      page.getByRole("button", { name: "Continue with Google" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Continue with GitHub" }),
    ).toBeVisible();

    // The email code sits behind "Other ways to sign in".
    await expect(page.getByLabel("Email")).toBeHidden();
    await page.getByRole("button", { name: "Other ways to sign in" }).click();

    await page.getByLabel("Email").fill("driver@example.com");
    await page.getByRole("button", { name: "Email me a code" }).click();
    await page.getByLabel("Code").fill("123456");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/car\/porsche\/911-sc$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Porsche 911 SC" }),
    ).toBeVisible();
  });

  test("data quality is public and reconciles the funnel (stubbed)", async ({ page }) => {
    await page.goto("/data");
    await expect(page.getByRole("heading", { level: 1, name: "Data quality" })).toBeVisible();
    await expect(page.getByText("1,000", { exact: true }).first()).toBeVisible();
    const funnel = page.getByRole("table", { name: /first rule that excludes it/ });
    await expect(funnel.locator('tr[data-stage="index"]')).toContainText("60.0%");
    await expect(funnel.getByRole("row", { name: /All results ingested/ })).toContainText("1,000");
    const live = page.locator('tr[data-source="live_sync"]');
    await expect(live).toContainText("Late");
    await expect(page.locator('tr[data-source="index"]')).toContainText("On time");
    await expect(page.getByText("1 of 4 stages is behind schedule")).toBeVisible();
    await expect(page.getByText("Live auctions is overdue right now.", { exact: false })).toBeVisible();
    await expect(page.locator('tr[data-alert="open"]')).toContainText("Restarted once");
    await expect(page.getByRole("table", { name: "Self-checks" }).getByText("Fail")).toHaveCount(0);
    // The footer's freshness line reads the same function and links to its table.
    await expect(page.getByRole("link", { name: /^Data as of Dec 9, 2026/ })).toHaveAttribute("href", "/data#freshness");
    await page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "Data quality" }).click();
    await expect(page).toHaveURL(/\/data$/);
  });

  test("research briefs are public and built from the data (stubbed)", async ({ page }) => {
    await page.goto("/research");
    await expect(page.getByRole("heading", { level: 1, name: "Research" })).toBeVisible();
    const makes = page.getByRole("table", { name: "Make briefs" });
    await expect(makes.getByRole("link", { name: "Porsche" })).toBeVisible();
    await expect(makes).toContainText("4,085");
    // Nav marks Research as the current section.
    await expect(page.getByRole("link", { name: "Research", exact: true })).toHaveAttribute("aria-current", "page");

    await makes.getByRole("link", { name: "Porsche" }).click();
    await expect(page).toHaveURL(/\/research\/make\/porsche$/);
    await expect(page.getByRole("heading", { level: 1, name: "Porsche market brief" })).toBeVisible();
    const narrative = page.getByTestId("brief-narrative");
    await expect(narrative).toContainText("The Borsa Porsche Index stood at 131.50");
    await expect(narrative).toContainText("4,085 cars sold in the twelve months to");
    await expect(narrative).toContainText("13.2% more than the year before");
    await expect(narrative).toContainText("the top sale was a 2005 Porsche Carrera GT at $4,568,000");
    // The stub model's endpoints are too thin for a brief, so no mover is named.
    await expect(narrative).not.toContainText("rose most");
    await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Sales by price band" })).toContainText("1,000");

    // The market brief lives under its month; an unknown make is a clear miss.
    await page.goto("/research/market/latest");
    await expect(page.getByRole("heading", { level: 1, name: "State of the market" })).toBeVisible();
    await expect(page.getByTestId("brief-narrative")).toContainText("3,189 cars sold in");
    await page.goto("/research/make/not-a-make");
    await expect(page.getByRole("heading", { level: 1, name: "No brief here" })).toBeVisible();
  });

  test("methodology stays public", async ({ page }) => {
    await page.goto("/methodology");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "How the index works",
      }),
    ).toBeVisible();
  });
});

test.describe("first sign-in", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test("a fresh user lands on the welcome questions, can skip through, and reaches the dashboard", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByRole("heading", { level: 1, name: "What do you use Borsa for?" })).toBeFocused();

    for (const question of [
      "Which makes and eras do you follow?",
      "Do you own a collector car?",
      "Typical budget per car?",
      "Your dashboard is ready",
    ]) {
      await page.getByRole("button", { name: "Skip", exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: question })).toBeFocused();
    }
    await page.getByRole("button", { name: "Open my dashboard" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    // Skipping still marks the user onboarded: no bounce back, even on reload.
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("answers build a watchlist and a garage car", async ({ page }) => {
    await page.goto("/welcome");
    await page.getByRole("button", { name: "Buying" }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await page.getByRole("button", { name: "Porsche", exact: true }).click();
    await page.getByRole("button", { name: "1980s" }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await page.getByRole("button", { name: "Yes", exact: true }).click();
    await page.getByRole("combobox", { name: "Search for a car you own" }).fill("911");
    await page.getByRole("option", { name: /Porsche 911 SC/ }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await page.getByRole("button", { name: "$75–200k" }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Your dashboard is ready" })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /Porsche 911 SC/ })).toBeChecked();
    await page.getByRole("button", { name: "Open my dashboard" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/garage");
    await expect(page.getByRole("link", { name: /Porsche 911 SC/ })).toBeVisible();
    await expect(page.getByText("$89,500").first()).toBeVisible();
  });

  test("Skip for now finishes immediately", async ({ page }) => {
    await page.goto("/welcome");
    await page.getByRole("button", { name: "Skip for now" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("settings stays reachable before onboarding", async ({ page }) => {
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole("heading", { level: 2, name: "Preferences" })).toBeVisible();
  });
});

test.describe("signed in", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await markOnboarded(page);
  });

  test("root redirects to the dashboard and it renders", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/dashboard$/);
    // Scoped to the nav wordmark: "Borsa Auto" appears elsewhere on the page,
    // so a bare getByText matches several elements.
    const brandLink = page.getByRole("link", {
      name: "Borsa Auto",
      exact: true,
    });
    await expect(brandLink).toBeVisible();
    await expect(brandLink.locator("svg")).toBeVisible();
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
      "href",
      "/favicon.svg",
    );
    await expect(
      page.getByRole("link", { name: "Live Auctions" }),
    ).toBeVisible();
    // The header carries only what works: no plan picker, no dead bell.
    const header = page.getByRole("banner").first();
    await expect(header.getByRole("button", { name: "Account" })).toBeVisible();
    await expect(header.getByText("Free plan")).toHaveCount(0);
    await expect(header.getByRole("button", { name: "Notifications" })).toHaveCount(0);
  });

  test("dashboard renders live model data (stubbed)", async ({ page }) => {
    await page.goto("/dashboard");
    const screener = page.locator("section", {
      has: page.locator("#screener-heading"),
    });
    // $89,500 is the last stubbed median, the model's headline price.
    const row = screener.getByRole("row", { name: /Porsche 911 SC/ });
    await expect(row.getByRole("link", { name: /Porsche 911 SC/ })).toBeVisible();
    await expect(row.getByRole("cell", { name: "$89,500" })).toBeVisible();
    await expect(screener.getByText("1 model", { exact: true })).toBeVisible();
  });

  test("dashboard hero shows the headline index (stubbed)", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page.getByTestId("headline-index-level")).toHaveText("110.50");
    await expect(
      page.getByText("11 models priced from 90 sales", { exact: false }),
    ).toBeVisible();
  });

  test("segment indexes list the family and leave the headline to the hero (stubbed)", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    const panel = page.getByRole("region", { name: /market indexes/i });
    // Both stubbed segments render as rows, in SEGMENTS order: tiers before countries.
    const rows = panel.getByRole("button", { name: /models ·/ });
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toHaveAccessibleName(/Blue Chip Index/);
    await expect(rows.last()).toHaveAccessibleName(/German Index/);
    // `Market` is in the stubbed data but belongs to the hero panel, not this list.
    await expect(panel.getByRole("button", { name: /Borsa Collector Car Index/ })).toHaveCount(0);
    // Selecting a row charts it, with the membership rule spelled out under the chart.
    await rows.last().click();
    await expect(panel.getByText("Models from German makes.", { exact: false })).toBeVisible();
  });

  test("the chart offers no window the monthly series cannot fill (stubbed)", async ({ page }) => {
    await page.goto("/dashboard");
    const ranges = page.getByRole("group", { name: /time range/i });
    // A monthly index has no one-month window: it would hold two points.
    await expect(ranges.getByRole("button", { name: "1 month" })).toHaveCount(0);
    await expect(ranges.getByRole("button", { name: "3 months" })).toBeVisible();
  });

  test("dashboard has one range selector, and the info popover links to the methodology", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    // The index chart's buttons are the only time-range control on the page.
    await expect(page.getByRole("group", { name: /time range/i })).toHaveCount(1);
    await page.getByRole("button", { name: "3 months" }).click();
    await expect(page.getByText("Window 3 months")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Window 3 months")).toBeVisible();

    await page.getByRole("button", { name: "How the index works" }).click();
    await page.getByRole("link", { name: "How the index works" }).first().click();
    await expect(page).toHaveURL(/\/methodology$/);
  });

  test("command palette opens with the keyboard and jumps to a model (stubbed)", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    const input = await openPalette(page, "Control+k");
    await input.fill("911 1980");
    await page.getByRole("option", { name: /Porsche 911 SC/ }).click();
    await expect(page).toHaveURL(/\/car\/porsche\/911-sc$/);
  });

  test("command palette opens with Cmd+K, even from inside the chart (stubbed)", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    // Put focus in the chart's keyboard wrapper, the place a key handler is most likely to swallow it.
    await page.locator("[data-testid='headline-index-level']").click();
    await openPalette(page, "Meta+k");
    // Radix registers the dialog as the top dismissable layer in a re-render one
    // tick after it mounts and focuses the input; an Escape inside that gap is
    // ignored as "not the top layer" (CI lost ~1 run in 15 to it). No person types
    // that fast. Escape never reopens anything, so pressing until closed is safe.
    await expect(async () => {
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 500 });
    }).toPass({ timeout: 5_000 });
  });

  test("customize hides a panel and the choice survives a reload (stubbed)", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page.locator("#heatmap-heading")).toBeVisible();
    await page.getByRole("button", { name: "Customize" }).click();
    await page.getByRole("button", { name: "Hide Market heat map" }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator("#heatmap-heading")).toHaveCount(0);
    await page.reload();
    await expect(page.locator("#screener-heading")).toBeVisible();
    await expect(page.locator("#heatmap-heading")).toHaveCount(0);
  });

  test("arrange: the grid is static until edit mode; a dragged panel moves and stays moved (stubbed)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    const cell = (id: string) => page.locator(`[data-panel="${id}"]`);
    await expect(cell("watchlist")).toHaveAttribute("data-cell", /^8,\d+,4,/);
    // Normal mode: no grips, no resize handles.
    await expect(page.getByRole("button", { name: /^Move or resize/ })).toHaveCount(0);
    await expect(page.locator("[data-resize]")).toHaveCount(0);

    await page.getByRole("button", { name: "Arrange" }).click();
    await expect(page.getByTestId("edit-hint")).toBeVisible();
    await expect(page.getByRole("button", { name: "Move or resize Watchlist" })).toBeVisible();

    // Drag the watchlist by its header onto the index panel's left edge.
    const from = await cell("watchlist").locator("header").boundingBox();
    const onto = await cell("index").boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(onto.x + 40, onto.y + onto.height / 2, { steps: 8 });
    await expect(page.locator('[data-preview="watchlist"]')).toBeVisible();
    await page.mouse.up();

    await expect(cell("watchlist")).toHaveAttribute("data-cell", /^0,\d+,4,/);
    await expect(cell("index")).toHaveAttribute("data-cell", /^4,\d+,8,/);

    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.locator("[data-resize]")).toHaveCount(0);
    await page.reload();
    await expect(cell("watchlist")).toHaveAttribute("data-cell", /^0,\d+,4,/);
  });

  test("arrange: keyboard resizes a panel, Reset restores the default (stubbed)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    const cell = (id: string) => page.locator(`[data-panel="${id}"]`);
    await page.getByRole("button", { name: "Arrange" }).click();

    // Shift+Left moves the index's right edge one column, and the watchlist takes it.
    await page.getByRole("button", { name: "Move or resize Collector Car Index" }).focus();
    await page.keyboard.press("Shift+ArrowLeft");
    await expect(cell("index")).toHaveAttribute("data-cell", /^0,\d+,7,/);
    await expect(cell("watchlist")).toHaveAttribute("data-cell", /^7,\d+,5,/);
    // Arrow keys swap with the neighbour; focus stays on the grip.
    await page.keyboard.press("ArrowRight");
    await expect(cell("index")).toHaveAttribute("data-cell", /^5,\d+,7,/);
    await expect(page.getByRole("button", { name: "Move or resize Collector Car Index" })).toBeFocused();

    await page.getByRole("button", { name: "Reset layout" }).click();
    await expect(cell("index")).toHaveAttribute("data-cell", /^0,\d+,8,/);
    // Escape leaves edit mode.
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("edit-hint")).toHaveCount(0);
  });

  test("arrange: phones get one column and no editing (stubbed)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard");
    await expect(page.locator("#headline-index-heading")).toBeVisible();
    await expect(page.getByTestId("dashboard-grid")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Arrange" })).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("movers leave out thin markets; the watchlist suggests liquid models (stubbed)", async ({
    page,
  }) => {
    // One liquid model rising, one thin market (3 sales) with a huge jump.
    const thin = {
      ...stubModelRow,
      slug: "yugo/gv",
      make: "Yugo",
      model: "GV",
      sales_total: 6,
      sales_12m: 3,
      monthly_median: Array.from({ length: 60 }, (_, i) => (i < 58 ? 2000 : 80000)),
    };
    await page.route("**/rest/v1/model_price_stats**", (route) =>
      route.request().method() === "OPTIONS"
        ? route.fulfill({ status: 200, headers: corsHeaders })
        : route.fulfill({
            status: 200,
            headers: { ...corsHeaders, "content-type": "application/json" },
            body: JSON.stringify([stubModelRow, thin]),
          }),
    );
    await page.goto("/dashboard");

    const movers = page.locator("section", { has: page.locator("#movers-heading") });
    await expect(movers.getByRole("link", { name: /Porsche 911 SC/ })).toBeVisible();
    await expect(movers.getByText("Yugo GV")).toHaveCount(0);

    // Nothing tracked yet: suggestions, liquid model first, one click to track.
    const watchlist = page.locator("section", { has: page.locator("#watchlist-heading") });
    await expect(watchlist.getByText("Nothing tracked yet")).toBeVisible();
    await expect(watchlist.getByRole("listitem").first()).toContainText("Porsche 911 SC");
    await watchlist.getByRole("button", { name: "Track Porsche 911 SC" }).click();
    await expect(watchlist.getByText("1 tracked")).toBeVisible();
  });

  test("headline chart: crosshair readout, drag measures only, no focus box (stubbed)", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    const chart = page.getByTestId("stock-chart").first();
    await expect(chart).toBeVisible();
    // Wait for Recharts to lay out the plot before measuring.
    await expect(chart.locator(".recharts-cartesian-grid")).toBeVisible();
    const box = await chart.boundingBox();
    const y = box.y + box.height / 2;

    // Hovering the first month reads that month's level in the header.
    await page.mouse.move(box.x + 30, y);
    await expect(page.getByTestId("headline-index-level")).toHaveText("100.00");

    // Press-drag measures the span and then lets go of it: the window is
    // the reader's to choose from the range buttons, and a drag never changes it.
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, y, { steps: 6 });
    await page.mouse.up();
    await expect(page.getByRole("button", { name: "Reset zoom" })).toHaveCount(0);
    await expect(page.getByTestId("headline-index-level")).toBeVisible();

    // A mouse click never leaves a focus outline on the chart.
    await page.mouse.click(box.x + 40, y);
    const outline = await chart.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).toBe("none");
  });

  test("methodology page renders with the latest reading (stubbed)", async ({
    page,
  }) => {
    await page.goto("/methodology");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "How the index works",
      }),
    ).toBeVisible();
    await expect(
      page.getByText("is 110.50, computed from 11 models", { exact: false }),
    ).toBeVisible();
  });

  test("car page renders a model's live price and results (stubbed)", async ({
    page,
  }) => {
    await page.goto("/car/porsche/911-sc");
    await expect(
      page.getByRole("heading", { level: 1, name: "Porsche 911 SC" }),
    ).toBeVisible();
    await expect(page.getByText("$89,500").first()).toBeVisible();
    // Stat strip, sale legend and breadcrumb come from the same stubbed rows.
    await expect(page.getByText("Sales · 12 mo")).toBeVisible();
    await expect(page.getByText("Individual sale")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toBeVisible();
    await page.getByRole("button", { name: "COMPARABLE SALES" }).click();
    await expect(
      page.getByRole("link", { name: "1981 Porsche 911 SC Coupe" }),
    ).toBeVisible();
    await expect(page.getByRole("cell", { name: "$85,000" })).toBeVisible();
  });

  test("car page shows the model's licensed photo with its credit (stubbed)", async ({
    page,
  }) => {
    await page.goto("/car/porsche/911-sc");
    await expect(page.getByRole("img", { name: "1981 Porsche 911 SC" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Photo: Test Author" })).toHaveAttribute(
      "href",
      "https://commons.wikimedia.org/wiki/File:Porsche_911_SC.jpg",
    );
    await expect(page.getByRole("link", { name: "CC BY-SA 4.0" })).toBeVisible();
    // Listing photos are never rendered: no image may come from BaT.
    await expect(page.locator('img[src*="bringatrailer.com"]')).toHaveCount(0);
  });

  test("car page shows a placeholder when no photo is curated (stubbed)", async ({
    page,
  }) => {
    await page.route("**/rest/v1/model_photos**", (route) =>
      route.request().method() === "OPTIONS"
        ? route.fulfill({ status: 200, headers: corsHeaders })
        : route.fulfill({ status: 200, headers: { ...corsHeaders, "content-type": "application/json" }, body: "[]" }),
    );
    await page.goto("/car/porsche/911-sc");
    await expect(page.getByRole("img", { name: "No photo of the Porsche yet" })).toBeVisible();
    await expect(page.getByText("No licensed photo yet")).toBeVisible();
  });

  test("car page prices one specific car from the model's weights (stubbed)", async ({
    page,
  }) => {
    await page.goto("/car/porsche/911-sc");
    const panel = page.getByTestId("price-model");
    const estimate = panel.getByTestId("price-estimate");

    // Every control starts at the typical car, so the estimate is the median.
    await expect(estimate).toHaveText("$89,500");
    await expect(panel.getByText("At the model median.")).toBeVisible();

    // Half the typical mileage, at this model's elasticity of -0.2: 2^0.2 = +15%.
    await panel.getByRole("textbox", { name: "Odometer, miles" }).fill("30000");
    await expect(panel.getByText("+15%", { exact: true })).toBeVisible();
    await expect(estimate).not.toHaveText("$89,500");

    // A control appears only for an attribute that varies within the model.
    await expect(panel.getByRole("group", { name: "Manual gearbox" })).toBeVisible();
    await expect(panel.getByRole("group", { name: "Euro, JDM or RHD spec" })).toHaveCount(0);

    // Back to typical mileage, then an automatic. 90% of these are manual, so an
    // automatic sits 0.9 of the manual weight below: exp(-0.0854 x 0.9) - 1 = -7.4%.
    await panel.getByRole("textbox", { name: "Odometer, miles" }).fill("");
    await panel.getByRole("group", { name: "Manual gearbox" }).getByRole("button", { name: "No" }).click();
    await expect(panel.getByText("−7.4%", { exact: true })).toBeVisible();

    // The invented value-factor card this replaced is gone.
    await expect(page.getByText("Matching numbers")).toHaveCount(0);
  });

  test("car page links a model and its variants: make, model, variant (stubbed)", async ({
    page,
  }) => {
    // A variant split off the 911 SC page, priced well above it.
    const variant = {
      ...stubModelRow,
      slug: "porsche/911-sc-weissach",
      model: "911 SC Weissach",
      sales_total: 6,
      sales_12m: 3,
      monthly_median: Array.from({ length: 60 }, () => 150000),
      parent_slug: "porsche/911-sc",
    };
    await page.route("**/rest/v1/model_price_stats**", (route) =>
      route.request().method() === "OPTIONS"
        ? route.fulfill({ status: 200, headers: corsHeaders })
        : route.fulfill({
            status: 200,
            headers: { ...corsHeaders, "content-type": "application/json" },
            body: JSON.stringify([stubModelRow, variant]),
          }),
    );

    await page.goto("/car/porsche/911-sc");
    const family = page.getByRole("navigation", { name: "911 SC variants" });
    await expect(family.getByRole("link", { name: /^911 SC \$/ })).toHaveAttribute("aria-current", "page");
    await family.getByRole("link", { name: /911 SC Weissach/ }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Porsche 911 SC Weissach" })).toBeVisible();
    // The breadcrumb runs through the parent model.
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "911 SC" }),
    ).toHaveAttribute("href", "/car/porsche/911-sc");
  });

  test("brand page renders live models and top sales (stubbed)", async ({
    page,
  }) => {
    await page.goto("/brand/porsche");
    await expect(
      page.getByRole("heading", { level: 1, name: /porsche/i }),
    ).toBeVisible();
    // The stat strip leads with the tracked-model count.
    await expect(page.getByText("Models tracked")).toBeVisible();
    await expect(page.getByRole("link", { name: "911 SC", exact: true }).first()).toBeVisible();
    await expect(
      page.getByRole("link", { name: "1981 Porsche 911 SC Coupe" }),
    ).toBeVisible();
  });

  test("model lists show the curated photo, else the make's mark (stubbed)", async ({
    page,
  }) => {
    await page.goto("/brand/porsche");
    const models = page.getByRole("table");
    const thumb = models.getByRole("img", { name: "1981 Porsche 911 SC" });
    await expect(thumb).toBeVisible();
    // The small Wikimedia width, never a listing photo; credit on hover.
    await expect(thumb).toHaveAttribute("src", /^https:\/\/upload\.wikimedia\.org\/.+\/500px-Porsche_911_SC\.jpg$/);
    await expect(thumb.locator("..")).toHaveAttribute("title", "1981 Porsche 911 SC. Photo: Test Author / CC BY-SA 4.0");

    const input = await openPalette(page, "Control+k");
    await input.fill("911 1980");
    await expect(
      page.getByRole("option", { name: /Porsche 911 SC/ }).getByRole("img", { name: "1981 Porsche 911 SC" }),
    ).toBeVisible();
    await expect(page.locator('img[src*="bringatrailer.com"]')).toHaveCount(0);
  });

  test("model lists fall back to the make's mark with no photo (stubbed)", async ({
    page,
  }) => {
    await page.route("**/rest/v1/model_photos**", (route) =>
      route.request().method() === "OPTIONS"
        ? route.fulfill({ status: 200, headers: corsHeaders })
        : route.fulfill({ status: 200, headers: { ...corsHeaders, "content-type": "application/json" }, body: "[]" }),
    );
    await page.goto("/brand/porsche");
    const models = page.getByRole("table");
    await expect(models.getByRole("link", { name: "911 SC", exact: true })).toBeVisible();
    await expect(models.getByRole("img", { name: "Porsche" })).toBeVisible();
    await expect(models.locator("img")).toHaveCount(0);
  });

  test("garage: add, value and remove a car (stubbed)", async ({ page }) => {
    await page.goto("/garage");
    await expect(page.getByRole("heading", { level: 1, name: "Garage" })).toBeVisible();
    await expect(page.getByText("Add the first car you own")).toBeVisible();

    await page.getByRole("button", { name: "Add a car" }).click();
    await page.getByRole("combobox", { name: "Search for your car's model" }).fill("911");
    await page.getByRole("option", { name: /Porsche 911 SC/ }).click();
    await page.getByLabel("Purchase price").fill("70000");
    await page.getByRole("button", { name: "Add to garage" }).click();

    const row = page.getByRole("listitem").filter({ hasText: "Porsche 911 SC" });
    await expect(row.getByText("$70,000")).toBeVisible();
    await expect(row.getByText("$89,500")).toBeVisible();
    await expect(row.getByText("+$19,500")).toBeVisible();

    await page.getByRole("button", { name: /^Remove .*911 SC/ }).click();
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.getByText("Add the first car you own")).toBeVisible();
  });

  test("car page's Add to My Garage opens the garage sheet on that model (stubbed)", async ({ page }) => {
    await page.goto("/car/porsche/911-sc");
    await page.getByRole("link", { name: "Add to My Garage" }).click();
    await expect(page).toHaveURL(/\/garage$/);
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByText("Porsche 911 SC")).toBeVisible();
    await sheet.getByRole("button", { name: "Add to garage" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: "Porsche 911 SC" })).toBeVisible();
  });

  test("car page shows no illustrative or invented figures (stubbed)", async ({ page }) => {
    await page.goto("/car/porsche/911-sc");
    await expect(page.getByRole("heading", { level: 1, name: "Porsche 911 SC" })).toBeVisible();
    await page.getByRole("button", { name: "MARKET ANALYSIS" }).click();
    await expect(page.getByText(/Illustrative|Liquidity Score|Buy Signal|Set Price Alert/)).toHaveCount(0);
  });

  test("garage: watchlists can be created and renamed (stubbed)", async ({ page }) => {
    await page.goto("/garage");
    await page.getByRole("tab", { name: "Saved watchlists" }).click();
    await page.getByRole("button", { name: "New watchlist" }).click();
    await page.getByLabel("Watchlist name").fill("Air-cooled");
    await page.getByRole("button", { name: "Create" }).click();
    await expect(page.getByRole("heading", { level: 2, name: /Air-cooled/ })).toBeVisible();
    await page.getByRole("button", { name: "Rename Air-cooled" }).click();
    await page.getByLabel("New watchlist name").fill("Aircooled 911s");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { level: 2, name: /Aircooled 911s/ })).toBeVisible();
  });

  test("auctions page shows live Supabase results (stubbed)", async ({
    page,
  }) => {
    await page.goto("/auctions");
    await expect(
      page.getByRole("heading", { level: 1, name: "Auctions" }),
    ).toBeVisible();
    // The Supabase-backed table is on the RESULTS tab (default tab is LIVE).
    await page.getByRole("button", { name: "RESULTS" }).click();
    // Row rendered from the stubbed Supabase response, not mock data.
    await expect(page.getByText("1981 Porsche 911 SC")).toBeVisible();
    // "$85,000" also appears in the summary stats (avg price of the single
    // stub row), so target the table cell specifically.
    await expect(page.getByRole("cell", { name: "$85,000" })).toBeVisible();
  });

  test("auctions page shows auctions running now, and what closes today (stubbed)", async ({
    page,
  }) => {
    await page.goto("/auctions");
    // Both running auctions are live; only the 45-minute one closes within 24 hours.
    await expect(page.getByText("2 Live Now")).toBeVisible();
    await expect(page.getByText("1 Ending Today")).toBeVisible();

    const firebird = page.getByRole("link", { name: /Pontiac Firebird/ });
    await expect(firebird).toBeVisible();
    // A card goes to BaT: the bid and the bidding live there, not here.
    await expect(firebird).toHaveAttribute("href", /bringatrailer\.com\/listing\//);
    await expect(page.getByText("$30,750")).toBeVisible();
    // The sync time is quoted so an hour-old bid is not read as live.
    await expect(page.getByText(/Synced \d{2}:\d{2}/)).toBeVisible();

    await page.getByRole("button", { name: "ENDING SOON" }).click();
    await expect(page.getByText("1 closing in the next 24 hours")).toBeVisible();
    await expect(page.getByRole("link", { name: /Pontiac Firebird/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /560SEC/ })).toHaveCount(0);
  });

  test("settings shows profile, sign-in methods and two-factor", async ({
    page,
  }) => {
    const user = {
      ...stubUser,
      user_metadata: { full_name: "Ada Driver" },
      identities: [
        {
          identity_id: "i1",
          id: "g1",
          user_id: stubUser.id,
          provider: "google",
          identity_data: { email: "driver@example.com" },
        },
      ],
      factors: [],
    };
    await page.route("**/auth/v1/user**", (route) =>
      route.fulfill({
        status: 200,
        headers: corsHeaders,
        contentType: "application/json",
        body: JSON.stringify(user),
      }),
    );
    await page.route("**/auth/v1/settings**", (route) =>
      route.fulfill({
        status: 200,
        headers: corsHeaders,
        contentType: "application/json",
        body: JSON.stringify(authSettings),
      }),
    );
    await page.goto("/settings");
    await expect(
      page.getByRole("heading", { level: 1, name: "Settings" }),
    ).toBeVisible();
    await expect(page.getByText("Google", { exact: true })).toBeVisible();
    // Unlinked providers offer Connect; the only linked one can't be removed.
    await expect(page.getByRole("button", { name: "Connect" })).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Disconnect" })).toHaveCount(
      0,
    );
    await expect(page.getByRole("button", { name: "Set up" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Delete my account" }),
    ).toBeDisabled();
  });
});
