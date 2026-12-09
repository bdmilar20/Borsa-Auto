import { test, expect, Page } from "@playwright/test";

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

// One model in `model_market_stats`: 60 monthly medians from $60k up to $90k,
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
    i === 30 ? null : 60000 + i * 500
  ),
};

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
};

async function stubSupabase(page: Page) {
  const fulfill = (rows: object[]) => (route: Parameters<Parameters<Page["route"]>[1]>[0]) => {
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
  await page.route("**/rest/v1/model_market_stats**", fulfill([stubModelRow]));
}

test.beforeEach(async ({ page }) => {
  await stubSupabase(page);
});

test("root redirects to the dashboard and it renders", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/dashboard$/);
  // Scoped to the nav wordmark: "Borsa Auto" also appears as the byline on
  // every market-news item, so a bare getByText matches several elements.
  const brandLink = page.getByRole("link", { name: "Borsa Auto", exact: true });
  await expect(brandLink).toBeVisible();
  await expect(brandLink.locator("svg")).toBeVisible();
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", "/favicon.svg");
  await expect(
    page.getByRole("link", { name: "Live Auctions" })
  ).toBeVisible();
});

test("dashboard renders live model data (stubbed)", async ({ page }) => {
  await page.goto("/dashboard");
  const screener = page.locator("section", { has: page.locator("#screener-heading") });
  // $89,500 is the last stubbed median, the model's headline price.
  await expect(screener.getByRole("link", { name: "Porsche 911 SC, $89,500" })).toBeVisible();
  await expect(screener.getByText("1 model", { exact: true })).toBeVisible();
});

test("car page renders a model's live price and results (stubbed)", async ({ page }) => {
  await page.goto("/car/porsche/911-sc");
  await expect(page.getByRole("heading", { level: 1, name: "Porsche 911 SC" })).toBeVisible();
  await expect(page.getByText("$89,500").first()).toBeVisible();
  await page.getByRole("button", { name: "AUCTION RESULTS" }).click();
  await expect(page.getByRole("link", { name: "1981 Porsche 911 SC Coupe" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "$85,000" })).toBeVisible();
});

test("brand page renders live models and top sales (stubbed)", async ({ page }) => {
  await page.goto("/brand/porsche");
  await expect(
    page.getByRole("heading", { level: 1, name: /porsche/i })
  ).toBeVisible();
  await expect(page.getByText("1 model", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "1981 Porsche 911 SC Coupe" })).toBeVisible();
});

test("garage page renders", async ({ page }) => {
  await page.goto("/garage");
  await expect(page.getByText("Borsa Auto")).toBeVisible();
});

test("auctions page shows live Supabase results (stubbed)", async ({
  page,
}) => {
  await page.goto("/auctions");
  await expect(
    page.getByRole("heading", { level: 1, name: "Auctions" })
  ).toBeVisible();
  // The Supabase-backed table is on the RESULTS tab (default tab is LIVE).
  await page.getByRole("button", { name: "RESULTS" }).click();
  // Row rendered from the stubbed Supabase response, not mock data.
  await expect(page.getByText("1981 Porsche 911 SC")).toBeVisible();
  // "$85,000" also appears in the summary stats (avg price of the single
  // stub row), so target the table cell specifically.
  await expect(page.getByRole("cell", { name: "$85,000" })).toBeVisible();
});
