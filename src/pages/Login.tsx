import { useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/useAuth";
import AuthShell, { Field, FormNote, SubmitButton } from "@/components/auth/AuthShell";

type Mode = "signin" | "signup" | "reset";

const COPY: Record<Mode, { title: string; subtitle: string; submit: string }> = {
  signin: { title: "Sign in", subtitle: "Collector car prices, indexes and auction results.", submit: "Sign in" },
  signup: { title: "Create your account", subtitle: "Free while Borsa Auto is in beta.", submit: "Create account" },
  reset: { title: "Reset your password", subtitle: "We'll email you a link to choose a new one.", submit: "Send reset link" },
};

/** Only same-origin paths, so ?next= can't be used to bounce users off-site. */
const safeNext = (next: string | null) =>
  next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

const Login = () => {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const mode: Mode = params.get("mode") === "signup" ? "signup" : params.get("mode") === "reset" ? "reset" : "signin";
  const next = safeNext(params.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  if (!loading && session) return <Navigate to={next} replace />;

  const switchMode = (to: Mode) => {
    setNote(null);
    const p = new URLSearchParams(params);
    if (to === "signin") p.delete("mode");
    else p.set("mode", to);
    setParams(p, { replace: true });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setNote(null);
    const origin = window.location.origin;

    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setNote(error.message);
      else navigate(next, { replace: true });
    } else if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${origin}${next}` },
      });
      if (error) setNote(error.message);
      // With email confirmation on, signUp returns no session until the link is clicked.
      else if (!data.session) setNote(`Check ${email} for a link to confirm your account.`);
      else navigate(next, { replace: true });
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${origin}/update-password`,
      });
      setNote(error ? error.message : `If ${email} has an account, a reset link is on its way.`);
    }
    setBusy(false);
  };

  const copy = COPY[mode];

  return (
    <AuthShell title={copy.title} subtitle={copy.subtitle}>
      <form onSubmit={submit} className="space-y-5" noValidate={false}>
        <Field
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        {mode !== "reset" && (
          <Field
            label="Password"
            type="password"
            name="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            minLength={mode === "signup" ? 8 : undefined}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        {note && <FormNote>{note}</FormNote>}
        <SubmitButton busy={busy}>{copy.submit}</SubmitButton>
      </form>

      <div className="mt-8 space-y-3 border-t border-border pt-6 text-sm text-muted-foreground">
        {mode === "signin" && (
          <>
            <p>
              New to Borsa Auto?{" "}
              <button type="button" onClick={() => switchMode("signup")} className="text-foreground underline-offset-4 hover:underline">
                Create an account
              </button>
            </p>
            <p>
              <button type="button" onClick={() => switchMode("reset")} className="text-foreground underline-offset-4 hover:underline">
                Forgot your password?
              </button>
            </p>
          </>
        )}
        {mode !== "signin" && (
          <p>
            {mode === "signup" ? "Already have an account? " : "Remembered it? "}
            <button type="button" onClick={() => switchMode("signin")} className="text-foreground underline-offset-4 hover:underline">
              Sign in
            </button>
          </p>
        )}
      </div>
    </AuthShell>
  );
};

export default Login;
