import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useMfaRequired } from "@/hooks/use-mfa-required";
import { useAuth } from "@/lib/useAuth";
import { usePreferences } from "@/lib/preferences";
import MfaChallenge from "./MfaChallenge";

const DEV_BYPASS = import.meta.env.DEV && import.meta.env.VITE_DEV_AUTH_BYPASS === "1";

const ONBOARDING_EXEMPT = ["/welcome", "/settings"];

const RequireAuth = () => {
  const { session, loading } = useAuth();
  const location = useLocation();
  const prefs = usePreferences();
  const needsMfa = useMfaRequired(session);

  if (loading) return null;
  if (DEV_BYPASS) return <Outlet />;

  if (!session) {
    const next = location.pathname + location.search;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }

  if (needsMfa === null) return null;
  if (needsMfa) return <MfaChallenge />;

  if (prefs.isPending && prefs.failureCount === 0) return null;
  if (prefs.isSuccess && !prefs.preferences.onboardedAt && !ONBOARDING_EXEMPT.includes(location.pathname)) {
    return <Navigate to="/welcome" replace />;
  }

  return <Outlet key={session.user?.id} />;
};

export default RequireAuth;
