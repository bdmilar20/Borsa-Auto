import { test, expect, daysAgo, monthStart, type ModelStatsRow, type SaleRow } from "./fixtures/app";

const flat = (price: number) => Array.from({ length: 60 }, (_, i) => price - (59 - i) * 100);

const model = (slug: string, name: string, price: number, extra: Partial<ModelStatsRow> = {}): ModelStatsRow => ({
  slug,
  make: "Porsche",
  model: name,
  year_min: 1995,
  year_max: 1998,
  sales_total: 300,
  sales_12m: 40,
  last_sale_date: daysAgo(5),
  first_month: monthStart(59),
  monthly_median: flat(price),
  ...extra,
});

const MODELS = [
  model("porsche/993", "993", 120_000),
  model("porsche/993-turbo", "993 Turbo", 250_000, { parent_slug: "porsche/993", sales_12m: 9 }),
  model("porsche/993-rs", "993 RS", 400_000, {
    parent_slug: "porsche/993",
    sales_12m: 2,
    year_min: 1995,
    year_max: 1996,
    monthly_count: Array.from({ length: 60 }, () => 2),
  }),
];

const SALES: SaleRow[] = Array.from({ length: 30 }, (_, i) => {
  const year = [1995, 1996, 1997][i % 3];
  const mileage = (i + 1) * 4_000;
  return {
    id: i + 1,
    title: `${year} Porsche 911 Carrera Lot ${i + 1}`,
    year,
    make: "Porsche",
    model: "911",
    sold_price_usd: 150_000 - mileage + (year === 1997 ? 20_000 : 0),
    sold_date: daysAgo(10 + i * 7),
    outcome: i === 29 ? "bid_to" : "sold",
    mileage,
    url: `https://example.com/lot-${i + 1}`,
  };
});

test.use({ data: { models: MODELS, sales: SALES } });

test.describe("car page price drivers", () => {
  test("price vs mileage plots the sales and summarises the trend", async ({ page }) => {
    await page.goto("/car/porsche/993");
    await page.getByRole("button", { name: "PRICE DRIVERS" }).click();

    const scatter = page.getByRole("img", { name: /Price against mileage for 30 recent results/ });
    await expect(scatter).toBeVisible();
    await expect(scatter.locator(".recharts-scatter-symbol")).toHaveCount(30 + 5);
    await expect(page.getByText("Log price scale", { exact: false })).toBeVisible();
    await expect(page.getByText("Median $142,000 under 20k miles, $48,000 above 96k miles.")).toBeVisible();
  });

  test("model years compare medians and flag the premium year", async ({ page }) => {
    await page.goto("/car/porsche/993");
    await page.getByRole("button", { name: "PRICE DRIVERS" }).click();

    const year = (y: number) => page.getByRole("row").filter({ hasText: String(y) }).first();
    await expect(year(1995)).toContainText("10");
    await expect(year(1997)).toContainText("10");
    const median = async (y: number) =>
      Number((await year(y).getByRole("cell").nth(2).innerText()).replace(/[^0-9]/g, ""));
    expect(await median(1997)).toBeGreaterThan(await median(1995));
  });

  test("the model family compares every variant with its own change", async ({ page }) => {
    await page.goto("/car/porsche/993");
    await expect(page.getByText("Variants · median")).toBeVisible();
    const chips = page.getByRole("navigation", { name: "993 variants" });
    await expect(chips.getByRole("link", { name: /RS/ })).toHaveAttribute("title", /2 sold in 12 months/);

    await page.getByRole("button", { name: "MARKET ANALYSIS" }).click();
    const family = page.getByRole("table", { name: /993 and its variants/ });
    await expect(family.getByRole("row")).toHaveCount(4);
    const row = (name: string) => family.getByRole("row").filter({ has: page.getByText(name, { exact: true }) });
    await expect(row("993")).toHaveAttribute("aria-current", "page");
    await expect(row("993 Turbo")).toContainText("$250,000");
    await expect(row("993 Turbo")).toContainText("+2.4%");
    await expect(row("993 RS")).toContainText("1995–1996");
    await expect(row("993 RS").getByRole("cell").nth(3)).toHaveText("—");
  });
});
