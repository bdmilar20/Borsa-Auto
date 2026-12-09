import { defineConfig } from "@playwright/test";

// Override when another local project already occupies the default Vite port.
const port = Number(process.env.PLAYWRIGHT_PORT ?? 8080);

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
  },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    port,
    reuseExistingServer: !process.env.CI,
    // Dummy values so the Supabase client can construct; tests stub the
    // REST endpoint via page.route, so no real project is ever contacted.
    env: {
      VITE_SUPABASE_URL: "http://supabase.test",
      VITE_SUPABASE_ANON_KEY: "test-anon-key",
      // A local .env.local may turn on the dev-only auth bypass; tests need the real gate.
      VITE_DEV_AUTH_BYPASS: "0",
    },
  },
});
