import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AuthContext, type AuthState } from "@/lib/useAuth";

/**
 * Mirrors the Supabase session into React. supabase-js persists the session in
 * localStorage and refreshes it on its own; this only subscribes to changes.
 */
export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [state, setState] = useState<AuthState>({ session: null, loading: true });

  useEffect(() => {
    // onAuthStateChange fires INITIAL_SESSION once the stored session is loaded,
    // so there is no separate getSession() call to race against it.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState({ session, loading: false });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
};
