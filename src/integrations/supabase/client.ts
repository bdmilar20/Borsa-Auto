import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

const supabaseUrl: string | undefined = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey: string | undefined = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * The Supabase variables a local run is missing; empty in every deployed build.
 * `main.tsx` shows setup instructions instead of the app when this is not empty.
 */
export const missingSupabaseEnv = [
  supabaseUrl ? null : "VITE_SUPABASE_URL",
  supabaseAnonKey ? null : "VITE_SUPABASE_ANON_KEY",
].filter((name): name is string => name != null);

// Unconfigured, the client gets a placeholder so importing it cannot throw
// (supabase-js rejects an empty URL); nothing calls it, because the app is not rendered.
export const supabase = createClient<Database>(supabaseUrl || "http://localhost:54321", supabaseAnonKey || "unset", {
  auth: {
    // PKCE: the OAuth redirect carries a one-time code bound to a verifier kept
    // in this browser, never the tokens themselves.
    flowType: "pkce",
  },
});
