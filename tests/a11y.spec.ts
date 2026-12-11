import { test, expect, daysAgo, monthStart } from "./fixtures/app";

/**
 * Keyboard and screen-reader behaviour that a contrast or lint check cannot see.
 * The model rises $1,000 a month from $100,000, so its chart summary is exact.
 */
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

test.describe("accessibility", () => {
  test("the first tab stop skips the nav and lands on the page", async ({ page }) => {
    await page.goto("/garage");
    await expect(page.getByRole("heading", { level: 1, name: "Garage" })).toBeVisible();

    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page.locator("main#main")).toBeFocused();
  });

  test("closing the command palette returns focus to what opened it", async ({ page }) => {
    await page.goto("/garage");
    const search = page.getByRole("button", { name: "Search models" });
    await search.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(search).toBeFocused();
  });

  test("every header control fits on screen from phone to desktop", async ({ page }) => {
    // At 768px the full nav plus the wide search field pushed the account button off screen.
    for (const width of [375, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/garage");
      await expect(page.getByRole("heading", { level: 1, name: "Garage" })).toBeVisible();
      const rights = await page.locator("header a, header button").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().right));
      expect(Math.max(...rights), `header at ${width}px`).toBeLessThanOrEqual(width);
    }
  });

  test("a chart carries a text summary of what it draws", async ({ page }) => {
    await page.goto("/car/lotus/elan");
    const chart = page.getByRole("group", { name: /Lotus Elan price history\. Use the left/ });
    // 5Y default: all 60 months, $40,000 → $99,000.
    await expect(chart).toHaveAccessibleDescription(/\$40,000 to \$99,000 \(\+147\.5%\); high \$99,000 in .+, low \$40,000 in .+\./);
  });

  test("keyboard focus is visible", async ({ page }) => {
    await page.goto("/garage");
    await expect(page.getByRole("heading", { level: 1, name: "Garage" })).toBeVisible();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    const focused = page.locator(":focus-visible");
    await expect(focused).toHaveCount(1);
    const outline = await focused.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe("none");
  });

  test("reduced motion stops the live pulse", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/auctions");
    // Wait for the page itself: until its chunk arrives the route skeleton is
    // on screen, and its blocks pulse too.
    await expect(page.getByRole("heading", { level: 1, name: "Auctions" })).toBeVisible();
    const pulse = page.getByRole("main").locator(".animate-pulse").first();
    await expect(pulse).toBeAttached();
    expect(await pulse.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });
});
