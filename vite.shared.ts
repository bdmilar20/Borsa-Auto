import type { Plugin } from "vite";

export const BROWSER_TARGETS = ["es2020", "edge88", "firefox78", "chrome87", "safari14"];

export const vendorChunks = {
  groups: [
    {
      name: "vendor-react",
      test: /@oxc-project\+runtime|[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run)[\\/]/,
      priority: 4,
    },
    { name: "vendor-supabase", test: /[\\/]node_modules[\\/]@supabase[\\/]/, priority: 3 },
    {
      name: "vendor-ui",
      test: /[\\/]node_modules[\\/](clsx|tailwind-merge|class-variance-authority|use-sync-external-store)[\\/]/,
      priority: 2,
    },
    {
      name: "vendor-charts",
      test: /[\\/]node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|internmap|decimal\.js-light|es-toolkit|@reduxjs|redux|react-redux|reselect|immer|eventemitter3)[\\/]/,
      priority: 1,
    },
  ],
};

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
