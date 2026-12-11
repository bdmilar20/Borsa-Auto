import type { Plugin } from "vite";

/**
 * Vendor chunk assignment for both Vite builds (app and landing).
 *
 * Route splitting does the real work; these groups keep large libraries that
 * change rarely in their own long-cached files, so a deploy that touches only
 * app code leaves them in the browser cache. Charts are kept apart so pages
 * without a chart never download them.
 */
const GROUPS: [chunk: string, pattern: RegExp][] = [
  ["vendor-react", /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run)[\\/]/],
  ["vendor-supabase", /[\\/]node_modules[\\/]@supabase[\\/]/],
  [
    "vendor-charts",
    /[\\/]node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|internmap|decimal\.js-light|es-toolkit|@reduxjs|redux|react-redux|reselect|immer|eventemitter3)[\\/]/,
  ],
  // Small helpers the shell and recharts share. Left unassigned, Rollup files
  // them with recharts and the entry chunk would import the whole chart chunk.
  // Radix stays unassigned so a page-only primitive (select, checkbox) ships
  // with its page rather than in the entry.
  ["vendor-ui", /[\\/]node_modules[\\/](clsx|tailwind-merge|class-variance-authority|use-sync-external-store)[\\/]/],
];

export function vendorChunk(id: string): string | undefined {
  // Rollup's CommonJS interop helper: every CJS package needs it, so it goes
  // with React, which the entry always loads.
  if (id.includes("commonjsHelpers")) return "vendor-react";
  if (!id.includes("node_modules")) return undefined;
  return GROUPS.find(([, pattern]) => pattern.test(id))?.[0];
}

/**
 * Adds `<link rel="preconnect">` for the Supabase API host, so the browser opens
 * the TLS connection while the scripts download instead of after React mounts.
 * The first market-data request is what the dashboard's largest paint waits on.
 * Skipped when the URL is not set (CI builds without secrets).
 */
export function supabasePreconnect(supabaseUrl: string | undefined): Plugin {
  return {
    name: "borsa-supabase-preconnect",
    transformIndexHtml() {
      if (!supabaseUrl) return [];
      const origin = new URL(supabaseUrl).origin;
      return [{ tag: "link", attrs: { rel: "preconnect", href: origin, crossorigin: "" }, injectTo: "head-prepend" }];
    },
  };
}
