import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { BROWSER_TARGETS, supabasePreconnect, vendorChunks } from "./vite.shared";

export default defineConfig(({ mode }) => ({
  root: path.resolve(__dirname, "landing"),
  publicDir: path.resolve(__dirname, "public"),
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
    target: BROWSER_TARGETS,
    outDir: path.resolve(__dirname, "dist-landing"),
    emptyOutDir: true,
    rolldownOptions: { output: { codeSplitting: vendorChunks } },
  },
}));
