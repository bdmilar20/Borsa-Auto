import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { BROWSER_TARGETS, supabasePreconnect, vendorChunks } from "./vite.shared";

export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), supabasePreconnect(loadEnv(mode, __dirname, "VITE_").VITE_SUPABASE_URL)],
  build: {
    target: BROWSER_TARGETS,
    rolldownOptions: { output: { codeSplitting: vendorChunks } },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
}));
