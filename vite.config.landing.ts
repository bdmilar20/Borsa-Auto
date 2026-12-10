import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { supabasePreconnect, vendorChunk } from "./vite.shared";

// Separate build for the public marketing site. It shares the design tokens in
// src/index.css and the Supabase client, but imports none of the app's pages —
// the dashboard is not present in this bundle at all.
export default defineConfig(({ mode }) => ({
  root: path.resolve(__dirname, "landing"),
  publicDir: path.resolve(__dirname, "public"),
  // envDir defaults to `root`; without this the repo-root .env is never read
  // and VITE_SUPABASE_* come back undefined.
  envDir: __dirname,
  server: {
    host: "::",
    port: 8081,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), supabasePreconnect(loadEnv(mode, __dirname, "VITE_").VITE_SUPABASE_URL)],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    outDir: path.resolve(__dirname, "dist-landing"),
    emptyOutDir: true,
    rollupOptions: { output: { manualChunks: vendorChunk } },
  },
}));
