import { test, expect, daysAgo, monthStart, type ModelStatsRow, type SaleRow } from "./fixtures/app";

/**
 * /car/:make/:model end to end, against data written here.
 *
 * The model: 60 monthly medians rising $1,000 a month from $100,000 to $159,000,
 * with a $170,000 spike at month 50 (the five-year high) and no sales in month
 * 58, which must carry month 57's price forward rather than interpolate.
 */
const MEDIANS = Array.from({ length: 60 }, (_, i) => (i === 58 ? null : i === 50 ? 170_000 : 100_000 + i * 1_000));

const eType: ModelStatsRow = {
  slug: "jaguar/e-type",
  make: "Jaguar",
  model: "E-Type",
  year_min: 1961,
  year_max: 1975,
  sales_total: 212,
  sales_12m: 31,
  last_sale_date: daysAgo(10),
  first_month: monthStart(59),
  monthly_median: MEDIANS,
  monthly_count: MEDIANS.map((v) => (v == null ? 0 : 9)),
};

const sale = (id: number, price: number, days: number, outcome: SaleRow["outcome"] = "sold"): SaleRow => ({
  id,
  title: `1966 Jaguar E-Type Lot ${id}`,
  year: 1966,
  make: "Jaguar",
  model: "E-Type",
  sold_price_usd: price,
  sold_date: daysAgo(days),
  outcome,
  mileage: null,
  url: `https://example.com/lot-${id}`,
});

const SALES = [sale(1, 155_000, 10), sale(2, 140_000, 20, "bid_to"), sale(3, 162_000, 40), sale(4, 150_000, 70)];

test.use({ data: { models: [eType], sales: SALES } });

test.describe("car page", () => {
  test("headline price, change and stat strip come from the model's own data", async ({ page }) => {
    await page.goto("/car/jaguar/e-type");
    // The readout header (title, price, change, strip) renders above the plot.
    const chart = page.getByRole("main");

    await expect(page.getByRole("heading", { level: 1, name: "Jaguar E-Type" })).toBeVisible();
    await expect(chart.getByText("212 sales on Bring a Trailer", { exact: false })).toBeVisible();
    // 5Y is the default window: $100,000 → $159,000. Anchored, because the
    // chart's screen-reader summary also contains "(+59.0%)".
    await expect(chart.getByText(/^↑ \+59\.0%$/)).toBeVisible();
    await expect(chart.getByText("over 5 years")).toBeVisible();

    // The strip: rolling median and count from the stats row, the rest from sold
    // lots only. The $140,000 bid-to never becomes the lowest sale.
    const strip = (label: string) => chart.getByText(label, { exact: true }).locator("..");
    await expect(strip("Median")).toContainText("$159,000");
    await expect(strip("Sales · 12 mo")).toContainText("31");
    await expect(strip("Lowest · 12 mo")).toContainText("$150,000");
    await expect(strip("Top · 12 mo")).toContainText("$162,000");
    await expect(strip("Most recent")).toContainText("$155,000");
    await expect(strip("Volume · 12 mo")).toContainText("$467k");
  });

  test("a narrower range re-measures the change from that window's first month", async ({ page }) => {
    await page.goto("/car/jaguar/e-type");
    const chart = page.getByRole("main");
    await expect(chart.getByText(/^↑ \+59\.0%$/)).toBeVisible();

    // 1Y: thirteen points, $147,000 → $159,000 = +8.2%.
    await page.getByRole("button", { name: "1Y, 1 year" }).click();
    await expect(chart.getByText(/^↑ \+8\.2%$/)).toBeVisible();
    await expect(chart.getByText("over 1 year")).toBeVisible();
  });

  test("the keyboard readout shows a gap month carrying the last price forward", async ({ page }) => {
    await page.goto("/car/jaguar/e-type");
    const plot = page.getByTestId("stock-chart");
    await expect(plot.locator(".recharts-cartesian-grid")).toBeVisible();
    await plot.focus();

    await page.keyboard.press("End");
    await expect(plot.getByText("$159,000", { exact: true })).toBeVisible();
    // Month 58 had no sales: it reads month 57's $157,000, not a midpoint ($158,000).
    await page.keyboard.press("ArrowLeft");
    await expect(plot.getByText("$157,000", { exact: true })).toBeVisible();
    await expect(page.getByText("$158,000", { exact: true })).toHaveCount(0);
  });

  test("comparable sales list sold lots and bid-to results, labelled apart", async ({ page }) => {
    await page.goto("/car/jaguar/e-type");
    await page.getByRole("button", { name: "COMPARABLE SALES" }).click();

    const row = (lot: number) => page.getByRole("row").filter({ hasText: `Lot ${lot}` });
    await expect(row(1)).toContainText("Sold");
    await expect(row(1)).toContainText("$155,000");
    await expect(row(2)).toContainText("Bid to");
    await expect(row(2)).toContainText("$140,000");
    await expect(row(1).getByRole("link")).toHaveAttribute("href", "https://example.com/lot-1");
  });

  test("comparable sales sort by price and filter to sold lots", async ({ page }) => {
    await page.goto("/car/jaguar/e-type");
    await page.getByRole("button", { name: "COMPARABLE SALES" }).click();
    const lots = page.getByRole("row").filter({ hasText: "Lot" });

    // Newest first by default.
    await expect(lots.first()).toContainText("Lot 1");
    // Price: highest first on the first click, lowest on the second.
    const price = page.getByRole("button", { name: "Price", exact: true });
    await price.click();
    await expect(page.getByRole("columnheader", { name: "Price", exact: true })).toHaveAttribute("aria-sort", "descending");
    await expect(lots.first()).toContainText("$162,000");
    await price.click();
    await expect(lots.first()).toContainText("$140,000");

    await page.getByRole("button", { name: /^Sold/ }).click();
    await expect(lots).toHaveCount(3);
    await expect(page.getByText("Bid to", { exact: true })).toHaveCount(0);
  });

  test("market analysis reports measured figures only", async ({ page }) => {
    await page.goto("/car/jaguar/e-type");
    await page.getByRole("button", { name: "MARKET ANALYSIS" }).click();

    const tile = (label: string) => page.getByText(label, { exact: true }).locator("..");
    await expect(tile("Appreciation Rate")).toContainText("+8.2%");
    await expect(tile("Sold · 12 mo")).toContainText("31");
    // $159,000 of the $170,000 high.
    await expect(tile("Of 5-yr high")).toContainText("94%");
  });

  test("tracking a model persists across a reload", async ({ page }) => {
    await page.goto("/car/jaguar/e-type");
    const track = page.getByRole("button", { name: "Track this model" });
    await expect(track).toHaveAttribute("aria-pressed", "false");
    await track.click();
    await expect(page.getByRole("button", { name: "Tracking" })).toHaveAttribute("aria-pressed", "true");

    await page.reload();
    await expect(page.getByRole("button", { name: "Tracking" })).toHaveAttribute("aria-pressed", "true");
  });

  test("an unknown slug says so and links back to the dashboard", async ({ page }) => {
    await page.goto("/car/jaguar/xj220");
    await expect(page.getByRole("heading", { level: 1, name: "Model not found" })).toBeVisible();
    await page.getByRole("link", { name: "← Back to Dashboard" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});

/**
 * A model page with no priced row of its own: every 300SL sale on BaT is filed
 * under the Gullwing or Roadster (ADR 0005), so `mercedes-benz/300sl` is only
 * named by its variants' `parent_slug`, as in production.
 */
const sl = (slug: string, model: string, median: number, years: [number, number]): ModelStatsRow => ({
  slug,
  make: "Mercedes-Benz",
  model,
  year_min: years[0],
  year_max: years[1],
  sales_total: 14,
  sales_12m: 3,
  last_sale_date: daysAgo(30),
  first_month: monthStart(59),
  monthly_median: Array.from({ length: 60 }, () => median),
  monthly_count: Array.from({ length: 60 }, () => 3),
  parent_slug: "mercedes-benz/300sl",
});

test.describe("model priced only by variant", () => {
  test.use({
    data: {
      models: [sl("mercedes-benz/300sl-gullwing", "300SL Gullwing", 1_555_500, [1954, 1957]), sl("mercedes-benz/300sl-roadster", "300SL Roadster", 1_300_000, [1957, 1962])],
      sales: [],
    },
  });

  test("the model's page lists its variants instead of a dead end", async ({ page }) => {
    await page.goto("/car/mercedes-benz/300sl");
    await expect(page.getByRole("heading", { level: 1, name: "Mercedes-Benz 300SL" })).toBeVisible();
    await expect(page).toHaveTitle(/^Mercedes-Benz 300SL · /);
    await expect(page.getByText("There is no single price for the 300SL", { exact: false })).toBeVisible();
    await expect(page.getByText("Model not found")).toHaveCount(0);

    // Each variant's own median, cheapest first; nothing is computed for the 300SL itself.
    const rows = page.getByRole("table", { name: /Variants of the Mercedes-Benz 300SL/ }).getByRole("row");
    await expect(rows.nth(1)).toContainText("300SL Roadster");
    await expect(rows.nth(1)).toContainText("$1,300,000");
    await expect(rows.nth(2)).toContainText("300SL Gullwing");
    await expect(rows.nth(2)).toContainText("$1,555,500");

    await page.getByRole("link", { name: "300SL Gullwing" }).click();
    await expect(page).toHaveURL(/\/car\/mercedes-benz\/300sl-gullwing$/);
    await expect(page.getByRole("heading", { level: 1, name: "Mercedes-Benz 300SL Gullwing" })).toBeVisible();
  });

  test("a variant links to its siblings and back to the model's page", async ({ page }) => {
    await page.goto("/car/mercedes-benz/300sl-gullwing");
    const family = page.getByRole("navigation", { name: "300SL variants" });
    await expect(family.getByRole("link", { name: /300SL Roadster/ })).toBeVisible();
    await expect(family.getByRole("link", { name: /300SL Gullwing/ })).toHaveAttribute("aria-current", "page");

    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "300SL", exact: true }).click();
    await expect(page).toHaveURL(/\/car\/mercedes-benz\/300sl$/);
    await expect(page.getByRole("heading", { level: 1, name: "Mercedes-Benz 300SL" })).toBeVisible();

    await page.goBack();
    await family.getByRole("link", { name: "All 300SL" }).click();
    await expect(page).toHaveURL(/\/car\/mercedes-benz\/300sl$/);
  });
});

/**
 * The VW military family from production: no row for `volkswagen/military`, two
 * priced variants, and the Schwimmwagen, whose one sale is older than the
 * five-year series, so it has a row but no priced month.
 */
const vw = (slug: string, model: string, median: number | null, lastSale: string, total: number): ModelStatsRow => ({
  slug,
  make: "Volkswagen",
  model,
  year_min: 1944,
  year_max: 1985,
  sales_total: total,
  sales_12m: 0,
  last_sale_date: lastSale,
  first_month: monthStart(59),
  monthly_median: Array.from({ length: 60 }, () => median),
  monthly_count: Array.from({ length: 60 }, () => (median == null ? 0 : 1)),
  parent_slug: "volkswagen/military",
});

test.describe("model with no sale in five years", () => {
  test.use({
    data: {
      models: [
        vw("volkswagen/iltis", "Iltis (Type 183)", 8_600, daysAgo(400), 6),
        vw("volkswagen/kubelwagen", "Kübelwagen (Type 82)", 99_000, daysAgo(900), 2),
        vw("volkswagen/schwimmwagen", "Schwimmwagen (Type 166)", null, "2020-09-16", 1),
      ],
      sales: [],
    },
  });

  test("says when it last sold, shows no price, and links to its family", async ({ page }) => {
    await page.goto("/car/volkswagen/schwimmwagen");
    await expect(page.getByRole("heading", { level: 1, name: "Volkswagen Schwimmwagen (Type 166)" })).toBeVisible();
    const message = page.getByRole("status");
    await expect(message).toContainText("in the last five years");
    await expect(message).toContainText("The last of its 1 sale was on Sep 16, 2020.");
    await expect(page.getByText("$", { exact: false })).toHaveCount(0);

    await message.getByRole("link", { name: "Other Military variants" }).click();
    await expect(page).toHaveURL(/\/car\/volkswagen\/military$/);
    await expect(page.getByRole("heading", { level: 1, name: "Volkswagen Military" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Iltis (Type 183)" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Kübelwagen (Type 82)" })).toBeVisible();
  });

  test("a slug with no row at all is still not found", async ({ page }) => {
    await page.goto("/car/volkswagen/thing");
    await expect(page.getByRole("heading", { level: 1, name: "Model not found" })).toBeVisible();
  });
});
