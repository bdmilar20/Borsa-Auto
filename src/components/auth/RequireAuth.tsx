import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/useAuth";
import MfaChallenge from "./MfaChallenge";

/**
 * Gate for the app's routes. Signed-out visitors go to /login and come back
 * after; accounts with two-factor on must pass it before any page renders.
 */
// Local visual review only: `VITE_DEV_AUTH_BYPASS=1` in a gitignored .env.local
// renders app routes signed out, reading public market data on the anon key.
// `import.meta.env.DEV` is false in every production build, so this is
// compiled out of what Vercel serves.
const DEV_BYPASS = import.meta.env.DEV && import.meta.env.VITE_DEV_AUTH_BYPASS === "1";

const RequireAuth = () => {
  const { session, loading } = useAuth();
  const location = useLocation();
  const [needsMfa, setNeedsMfa] = useState<boolean | null>(null);

  useEffect(() => {
    if (!session) return;
    let live = true;
    // Fails open: the UI only reads public market data, and the one sensitive
    // server action (delete_own_account) checks the aal claim itself.
    supabase.auth.mfa
      .getAuthenticatorAssuranceLevel()
      .then(
        ({ data }) =>
          live &&
          setNeedsMfa(
            data?.nextLevel === "aal2" && data.currentLevel !== "aal2",
          ),
      )
      .catch(() => live && setNeedsMfa(false));
    return () => {
      live = false;
    };
  }, [session]);

  // Render nothing while the stored session loads: a redirect here would bounce
  // every signed-in user through /login on a hard refresh.
  if (loading) return null;
  if (DEV_BYPASS) return <Outlet />;

  if (!session) {
    const next = location.pathname + location.search;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }

  if (needsMfa === null) return null;
  if (needsMfa) return <MfaChallenge />;

  return <Outlet />;
};

export default RequireAuth;
