import { type ReactNode } from "react";
import { useSupabaseAuthState } from "@/hooks/use-supabase-auth-state";
import { AuthContext } from "@/lib/useAuth";

/**
 * Mirrors the Supabase session into React. supabase-js persists the session in
 * localStorage and refreshes it on its own; this only subscribes to changes.
 */
export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const state = useSupabaseAuthState();

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
};
