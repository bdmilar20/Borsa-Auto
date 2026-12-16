import config from "../playwright.config";

describe("Playwright web server", () => {
  it("forces the real auth gate", () => {
    expect(config.webServer).toMatchObject({ env: { VITE_DEV_AUTH_BYPASS: "0" } });
  });
});
