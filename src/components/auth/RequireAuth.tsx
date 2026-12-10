import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/useAuth";
import { usePreferences } from "@/lib/preferences";
import MfaChallenge from "./MfaChallenge";
import { reportError } from "@/lib/reportError";

/**
 * Gate for the app's routes. Signed-out visitors go to /login and come back
 * after; accounts with two-factor on must pass it before any page renders.
 */
// Local visual review only: `VITE_DEV_AUTH_BYPASS=1` in a gitignored .env.local
// renders app routes signed out, reading public market data on the anon key.
// `import.meta.env.DEV` is false in every production build, so this is
// compiled out of what Vercel serves.
const DEV_BYPASS = import.meta.env.DEV && import.meta.env.VITE_DEV_AUTH_BYPASS === "1";

/** Routes a not-yet-onboarded user may visit without being sent to the questionnaire. */
const ONBOARDING_EXEMPT = ["/welcome", "/settings"];

const RequireAuth = () => {
  const { session, loading } = useAuth();
  const location = useLocation();
  const prefs = usePreferences();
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
      .catch((error) => {
        reportError("auth.mfa-level", error);
        if (live) setNeedsMfa(false);
      });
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

  // First sign-in: send the user through the questionnaire once. Wait for the
  // saved preferences so a returning user never flashes it, but fail open: once
  // a read has failed we cannot know, so we let the app render rather than trap
  // anyone behind a screen that cannot tell it is done. Skipping the questionnaire
  // also stamps `onboardedAt`, so this redirect cannot loop.
  if (prefs.isPending && prefs.failureCount === 0) return null;
  if (prefs.isSuccess && !prefs.preferences.onboardedAt && !ONBOARDING_EXEMPT.includes(location.pathname)) {
    return <Navigate to="/welcome" replace />;
  }

  return <Outlet />;
};

export default RequireAuth;
