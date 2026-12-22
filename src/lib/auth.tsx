import { type ReactNode } from "react";
import { useSupabaseAuthState } from "@/hooks/use-supabase-auth-state";
import { AuthContext } from "@/lib/useAuth";

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const state = useSupabaseAuthState();

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
};
