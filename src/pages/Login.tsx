import { useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronDown, Mail } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/useAuth";
import {
  OAUTH_PROVIDERS,
  PRIMARY_PROVIDERS,
  safeNext,
  useAuthSettings,
  type OAuthProviderId,
} from "@/lib/authProviders";
import AuthShell, { Field, FormNote, SubmitButton } from "@/components/auth/AuthShell";
import ProviderIcon from "@/components/auth/ProviderIcon";

const providerButton =
  "flex h-11 w-full items-center justify-center gap-3 border border-border bg-surface text-sm text-foreground transition-colors hover:border-border-hover disabled:opacity-50";

/**
 * One page for sign-in and sign-up: every method creates the account on first
 * use. Social providers first; email is a one-time code, not a password, so
 * there is no password to leak, reuse or reset.
 */
const Login = () => {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const { data: settings } = useAuthSettings();

  const [showOther, setShowOther] = useState(false);
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(params.get("error_description"));

  if (!loading && session) return <Navigate to={next} replace />;

  const enabled = OAUTH_PROVIDERS.filter((p) => settings?.external?.[p.id]);
  const primary = enabled.filter((p) => PRIMARY_PROVIDERS.includes(p.id));
  const secondary = enabled.filter((p) => !PRIMARY_PROVIDERS.includes(p.id));

  const withProvider = async (provider: OAuthProviderId) => {
    setBusy(provider);
    setNote(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        // Microsoft only returns an email address when asked for it.
        scopes: provider === "azure" ? "email" : undefined,
      },
    });
    // On success the browser is already leaving for the provider.
    if (error) {
      setNote(error.message);
      setBusy(null);
    }
  };

  const sendCode = async (event: FormEvent) => {
    event.preventDefault();
    setBusy("email");
    setNote(null);
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    setBusy(null);
    if (error) setNote(error.message);
    else setStep("code");
  };

  const verifyCode = async (event: FormEvent) => {
    event.preventDefault();
    setBusy("code");
    setNote(null);
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: "email" });
    setBusy(null);
    if (error) setNote(error.message);
    else navigate(next, { replace: true });
  };

  if (step === "code") {
    return (
      <AuthShell title="Check your email" subtitle={`We sent a 6-digit code to ${email}. It expires in an hour.`}>
        <form onSubmit={verifyCode} className="space-y-5">
          <Field
            label="Code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            className="tracking-[0.4em]"
          />
          {note && <FormNote>{note}</FormNote>}
          <SubmitButton busy={busy === "code"}>Continue</SubmitButton>
        </form>
        <button
          type="button"
          onClick={() => {
            setStep("email");
            setCode("");
            setNote(null);
          }}
          className="mt-6 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Use a different email
        </button>
      </AuthShell>
    );
  }

  const emailForm = (
    <form onSubmit={sendCode} className="space-y-4">
      <Field
        label="Email"
        type="email"
        name="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <SubmitButton busy={busy === "email"}>Email me a code</SubmitButton>
    </form>
  );

  return (
    <AuthShell
      title="Sign in to Borsa Auto"
      subtitle="New here? Any option below creates your free account."
    >
      <div className="space-y-3">
        {primary.map((p) => (
          <button key={p.id} type="button" disabled={busy !== null} onClick={() => withProvider(p.id)} className={providerButton}>
            <ProviderIcon id={p.id} />
            Continue with {p.label}
          </button>
        ))}
      </div>

      {note && (
        <div className="mt-5">
          <FormNote>{note}</FormNote>
        </div>
      )}

      {primary.length === 0 ? (
        // Before any provider is configured (or if settings fail to load), email is the way in.
        <div className="mt-2">{emailForm}</div>
      ) : (
        <div className="mt-6 border-t border-border pt-5">
          <button
            type="button"
            aria-expanded={showOther}
            onClick={() => setShowOther((v) => !v)}
            className="flex w-full items-center justify-between font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground transition-colors hover:text-foreground"
          >
            Other ways to sign in
            <ChevronDown className={`h-4 w-4 transition-transform ${showOther ? "rotate-180" : ""}`} />
          </button>
          {showOther && (
            <div className="mt-5 space-y-3">
              {secondary.map((p) => (
                <button key={p.id} type="button" disabled={busy !== null} onClick={() => withProvider(p.id)} className={providerButton}>
                  <ProviderIcon id={p.id} />
                  Continue with {p.label}
                </button>
              ))}
              <div className="flex items-center gap-2 pt-3 text-xs text-muted-foreground">
                <Mail className="h-3.5 w-3.5" /> Or get a one-time code by email
              </div>
              {emailForm}
            </div>
          )}
        </div>
      )}

      <p className="mt-10 text-xs leading-relaxed text-muted-foreground">
        By continuing you agree to the{" "}
        <a href="https://www.borsaauto.com/terms" className="underline underline-offset-4 hover:text-foreground">
          Terms
        </a>{" "}
        and{" "}
        <a href="https://www.borsaauto.com/privacy" className="underline underline-offset-4 hover:text-foreground">
          Privacy Policy
        </a>
        .
      </p>
    </AuthShell>
  );
};

export default Login;
