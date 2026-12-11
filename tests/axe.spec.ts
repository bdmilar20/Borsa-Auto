import AxeBuilder from "@axe-core/playwright";
import { test, expect, daysAgo, monthStart } from "./fixtures/app";

/**
 * Automated WCAG 2.2 A/AA scan of every route, on stubbed data. Fails on
 * serious and critical violations only: axe's minor and moderate findings are
 * often judgement calls, and a gate that cries wolf gets switched off.
 * Keyboard and screen-reader behaviour it cannot see lives in a11y.spec.ts.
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
    sales: [
      {
        id: 1,
        title: "1967 Lotus Elan S3 Coupe",
        year: 1967,
        make: "Lotus",
        model: "Elan",
        sold_price_usd: 98_000,
        sold_date: daysAgo(12),
        outcome: "sold",
        mileage: null,
        url: "https://example.com/lot-1",
      },
    ],
  },
});

const ROUTES: { path: string; ready: RegExp }[] = [
  { path: "/dashboard", ready: /Dashboard/ },
  { path: "/car/lotus/elan", ready: /Lotus Elan/ },
  { path: "/brand/Lotus", ready: /Lotus/ },
  { path: "/garage", ready: /Garage/ },
  { path: "/auctions", ready: /Auctions/ },
  { path: "/settings", ready: /Settings/ },
  { path: "/methodology", ready: /How the index works/ },
  { path: "/research", ready: /./ },
  { path: "/data", ready: /./ },
  { path: "/login", ready: /./ },
  { path: "/no-such-page", ready: /Page not found/ },
];

const SEVERE = new Set(["serious", "critical"]);

for (const { path, ready } of ROUTES) {
  test(`axe: ${path} has no serious or critical WCAG violations`, async ({ page }) => {
    // Reduced motion stops skeleton pulses, which axe would otherwise catch
    // mid-fade and report as low contrast.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: ready }).first()).toBeVisible();
    // Let queries settle so the scan sees the loaded page, not a skeleton.
    await page.waitForLoadState("networkidle");

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const severe = results.violations
      .filter((v) => SEVERE.has(v.impact ?? ""))
      .map((v) => ({
        rule: v.id,
        impact: v.impact,
        help: v.help,
        targets: v.nodes.slice(0, 5).map((n) => n.target.join(" ")),
      }));
    expect(severe, JSON.stringify(severe, null, 2)).toEqual([]);
  });
}
