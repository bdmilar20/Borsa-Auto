import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { AuthState } from "@/lib/useAuth";

export function useSupabaseAuthState(): AuthState {
  const [state, setState] = useState<AuthState>({ session: null, loading: true });

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState({ session, loading: false });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return state;
}
