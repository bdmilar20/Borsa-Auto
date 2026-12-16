import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    projects: [
      {
        resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
        test: {
          name: "jsdom",
          environment: "jsdom",
          env: { TZ: "UTC" },
          globals: true,
          setupFiles: ["./src/test/setup.ts"],
          include: ["src/**/*.{test,spec}.{ts,tsx}", "scripts/**/*.test.ts"],
          exclude: [
            "scripts/api/waitlist-notification.test.ts",
            "src/test/waitlist-notification.test.ts",
            "scripts/ingest/http.test.ts",
            "scripts/ingest/supabase.test.ts",
            "scripts/ingest/fixtures.test.ts",
          ],
        },
      },
      {
        resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
        test: {
          name: "node",
          environment: "node",
          env: { TZ: "UTC" },
          globals: true,
          setupFiles: ["./src/test/setup.ts"],
          include: [
            "scripts/api/waitlist-notification.test.ts",
            "src/test/waitlist-notification.test.ts",
            "scripts/ingest/http.test.ts",
            "scripts/ingest/supabase.test.ts",
            "scripts/ingest/fixtures.test.ts",
          ],
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}", "scripts/**/*.ts"],
      exclude: [
        "**/*.{test,spec}.{ts,tsx}",
        "src/test/**",
        "src/components/ui/**",
        "src/main.tsx",
        "**/*.d.ts",
      ],
      reporter: ["text-summary", "html", "lcov"],
      reportsDirectory: "coverage",
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
