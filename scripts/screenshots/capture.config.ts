import { defineConfig } from "@playwright/test";

// Captures the README and landing screenshots from the local app against the real
// project. See capture.spec.ts for how to run it.
const port = Number(process.env.SHOT_PORT ?? 8193);

export default defineConfig({
  testDir: ".",
  testMatch: "capture.spec.ts",
  timeout: 120_000,
  workers: 1,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1.5, // 2160x1350 images
    colorScheme: "dark",
  },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    cwd: "../..",
    port,
    reuseExistingServer: false,
    env: { VITE_DEV_AUTH_BYPASS: "0" },
  },
});
