import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import AuthShell, { Field, FormNote, SubmitButton } from "@/components/auth/AuthShell";

/** Second step for accounts with an authenticator app: the session stays at aal1 until this passes. */
const MfaChallenge = () => {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setNote(null);
    const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
    const factor = factors?.totp.find((f) => f.status === "verified");
    if (listError || !factor) {
      setBusy(false);
      setNote(listError?.message ?? "No authenticator is set up on this account.");
      return;
    }
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
    setBusy(false);
    // On success the session upgrades to aal2 and RequireAuth renders the page.
    if (error) setNote(error.message);
  };

  return (
    <AuthShell title="Two-factor authentication" subtitle="Enter the 6-digit code from your authenticator app.">
      <form onSubmit={submit} className="space-y-5">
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
        <SubmitButton busy={busy}>Verify</SubmitButton>
      </form>
      <button
        type="button"
        onClick={() => supabase.auth.signOut()}
        className="mt-6 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        Sign out
      </button>
    </AuthShell>
  );
};

export default MfaChallenge;
