import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import noComments from "./eslint/no-comments.js";
import { restrictedSyntax } from "./eslint/restricted-syntax.js";

const EFFECT_MESSAGE =
  "useEffect is banned outside src/hooks. Move the effect into a named hook in src/hooks, or compute derived state during render.";

const TIMER_MESSAGE =
  "Raw timers are banned. Use the helpers in src/lib/timers.ts or scripts/ingest/timers.ts, so every timer is cancellable and easy to find. Never use a timer to paper over an ordering bug.";

const SERVER_MESSAGE =
  "Client code in src/ never imports server code (scripts/, api/, supabase/functions/) or Node built-ins: server code holds the secret key and bypasses RLS. Tests may.";

const timerSelectors = ["setTimeout", "setInterval", "requestAnimationFrame", "requestIdleCallback"].flatMap((name) => [
  `CallExpression[callee.name='${name}']`,
  `CallExpression[callee.property.name='${name}']`,
]);

const borsa = {
  rules: {
    "no-comments": noComments,
    "no-raw-timers": restrictedSyntax(timerSelectors, TIMER_MESSAGE),
    "no-double-cast": restrictedSyntax(["TSAsExpression > TSAsExpression"], "Double casts hide type errors. Fix the types instead."),
    "no-effect-member": restrictedSyntax(["MemberExpression[object.name='React'][property.name=/^use(Layout|Insertion)?Effect$/]"], EFFECT_MESSAGE),
  },
};

const effectImports = {
  paths: [{ name: "react", importNames: ["useEffect", "useLayoutEffect", "useInsertionEffect"], message: EFFECT_MESSAGE }],
};

const serverImports = {
  patterns: [
    {
      regex: "^(\\.\\./)+(scripts|api|supabase)(/|$)|^@/\\.\\./",
      message: SERVER_MESSAGE,
    },
    {
      group: ["node:*", "fs", "fs/*", "path", "os", "child_process", "crypto"],
      message: SERVER_MESSAGE,
    },
  ],
};

const generated = ["src/components/ui/**", "src/hooks/use-toast.ts", "src/integrations/supabase/types.ts"];

export default tseslint.config(
  { ignores: ["dist", "dist-landing", "test-results", "playwright-report", "coverage"] },
  { linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "error" } },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx,js}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
      borsa,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
      "no-empty": ["error", { allowEmptyCatch: true }],
      "borsa/no-comments": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "borsa/no-double-cast": "error",
      "borsa/no-raw-timers": "error",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}", "landing/**/*.{ts,tsx}"],
    ignores: ["src/hooks/**", "src/test/**", "**/*.test.{ts,tsx}", ...generated],
    rules: {
      "@typescript-eslint/no-restricted-imports": ["error", effectImports],
      "borsa/no-effect-member": "error",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}", "landing/**/*.{ts,tsx}"],
    ignores: ["src/test/**", "**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", serverImports],
    },
  },
  {
    files: ["**/timers.ts"],
    rules: { "borsa/no-raw-timers": "off" },
  },
  {
    files: generated,
    rules: {
      "react-refresh/only-export-components": "off",
      "@typescript-eslint/no-empty-object-type": "off",
      "borsa/no-comments": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
      "borsa/no-double-cast": "off",
      "borsa/no-raw-timers": "off",
    },
  },
);
