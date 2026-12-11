import { daysAgo, expect, monthStart, test } from "./fixtures/app";

/**
 * Pages are separate chunks. When one fails to load, the route shows a way to
 * recover instead of unmounting the app to a blank screen.
 */
test.use({ data: { models: [], sales: [] } });

test("a page whose chunk fails to load offers a reload", async ({ page }) => {
  await page.route(/\/src\/pages\/Garage\.tsx/, (route) => route.abort());
  await page.goto("/garage");
  const alert = page.getByRole("alert");
  await expect(alert.getByRole("heading", { name: "This page could not load" })).toBeVisible();
  await expect(alert.getByRole("button", { name: "Reload" })).toBeVisible();
});

test("leaving a failed page clears the error", async ({ page }) => {
  await page.route(/\/src\/pages\/Garage\.tsx/, (route) => route.abort());
  await page.goto("/garage");
  await expect(page.getByRole("alert")).toBeVisible();
  // Client-side, as a nav link would: the app stays mounted, so the boundary
  // has to clear itself rather than be reset by a page load.
  await page.evaluate(() => {
    history.pushState({}, "", "/methodology");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.getByRole("heading", { level: 1, name: /How the index works/ })).toBeVisible();
});

test.describe("tab titles", () => {
  test.use({
    data: {
      models: [
        {
          slug: "lotus/elan",
          make: "Lotus",
          model: "Elan",
          year_min: 1962,
          year_max: 1975,
          sales_total: 80,
          sales_12m: 14,
          last_sale_date: daysAgo(12),
          first_month: monthStart(59),
          monthly_median: Array.from({ length: 60 }, (_, i) => 40_000 + i * 1_000),
        },
      ],
      sales: [],
    },
  });

  test("each page names its tab, brands as the data spells them", async ({ page }) => {
    for (const [path, title] of [
      ["/dashboard", "Dashboard · Borsa Auto"],
      ["/auctions", "Auctions · Borsa Auto"],
      ["/brand/lotus", "Lotus · Borsa Auto"],
      ["/brand/no-such-make", "Brand not found · Borsa Auto"],
    ] as const) {
      await page.goto(path);
      await expect(page).toHaveTitle(title);
    }
  });
});
