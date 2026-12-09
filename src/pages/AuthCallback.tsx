import { useEffect } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/lib/useAuth";
import { safeNext } from "@/lib/authProviders";

/**
 * Where OAuth providers send the browser back. supabase-js exchanges the PKCE
 * `code` in the URL for a session on load; this page only waits for that and
 * moves on.
 */
const AuthCallback = () => {
  const { session, loading } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const error = params.get("error_description") ?? params.get("error");

  useEffect(() => {
    document.title = "Signing in · Borsa Auto";
  }, []);

  if (error) return <Navigate to={`/login?error_description=${encodeURIComponent(error)}`} replace />;
  if (session) return <Navigate to={next} replace />;
  if (!loading && !params.get("code")) return <Navigate to="/login" replace />;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">Signing you in…</p>
    </div>
  );
};

export default AuthCallback;
