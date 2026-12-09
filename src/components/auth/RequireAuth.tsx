import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/useAuth";

/** Gate for the app's routes. Signed-out visitors go to /login and come back after. */
const RequireAuth = () => {
  const { session, loading } = useAuth();
  const location = useLocation();

  // Render nothing while the stored session loads: a redirect here would bounce
  // every signed-in user through /login on a hard refresh.
  if (loading) return null;

  if (!session) {
    const next = location.pathname + location.search;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }

  return <Outlet />;
};

export default RequireAuth;
