import { test, expect } from "./fixtures/app";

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

test("each page names its tab", async ({ page }) => {
  for (const [path, title] of [
    ["/dashboard", "Dashboard · Borsa Auto"],
    ["/auctions", "Auctions · Borsa Auto"],
    ["/brand/Lotus", "Lotus · Borsa Auto"],
  ] as const) {
    await page.goto(path);
    await expect(page).toHaveTitle(title);
  }
});
