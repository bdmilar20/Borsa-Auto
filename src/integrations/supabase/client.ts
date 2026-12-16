import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

const supabaseUrl: string | undefined = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey: string | undefined = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const missingSupabaseEnv = [
  supabaseUrl ? null : "VITE_SUPABASE_URL",
  supabaseAnonKey ? null : "VITE_SUPABASE_ANON_KEY",
].filter((name): name is string => name != null);

export const supabase = createClient<Database>(supabaseUrl || "http://localhost:54321", supabaseAnonKey || "unset", {
  auth: {
    flowType: "pkce",
  },
});
