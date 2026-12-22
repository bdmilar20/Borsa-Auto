import type { Plugin } from "vite";

export const BROWSER_TARGETS = ["es2020", "edge88", "firefox78", "chrome87", "safari14"];

const GROUPS: [chunk: string, pattern: RegExp][] = [
  ["vendor-react", /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run)[\\/]/],
  ["vendor-supabase", /[\\/]node_modules[\\/]@supabase[\\/]/],
  [
    "vendor-charts",
    /[\\/]node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|internmap|decimal\.js-light|es-toolkit|@reduxjs|redux|react-redux|reselect|immer|eventemitter3)[\\/]/,
  ],
  ["vendor-ui", /[\\/]node_modules[\\/](clsx|tailwind-merge|class-variance-authority|use-sync-external-store)[\\/]/],
];

export function vendorChunk(id: string): string | undefined {
  if (id.includes("commonjsHelpers")) return "vendor-react";
  if (!id.includes("node_modules")) return undefined;
  return GROUPS.find(([, pattern]) => pattern.test(id))?.[0];
}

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
