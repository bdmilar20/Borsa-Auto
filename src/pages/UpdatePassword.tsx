import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/useAuth";
import AuthShell, { Field, FormNote, SubmitButton } from "@/components/auth/AuthShell";

/**
 * Landing page for the password-reset email. supabase-js reads the recovery
 * token from the URL and signs the user in, so a session here means the link
 * was valid.
 */
const UpdatePassword = () => {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  if (loading) return null;

  if (!session) {
    return (
      <AuthShell title="This link has expired" subtitle="Reset links work once and expire after an hour.">
        <Link
          to="/login?mode=reset"
          className="font-mono text-xs uppercase tracking-[0.1em] text-foreground underline-offset-4 hover:underline"
        >
          Send a new link
        </Link>
      </AuthShell>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setNote(error.message);
    else navigate("/dashboard", { replace: true });
  };

  return (
    <AuthShell title="Choose a new password" subtitle={session.user.email}>
      <form onSubmit={submit} className="space-y-5">
        <Field
          label="New password"
          type="password"
          name="password"
          autoComplete="new-password"
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {note && <FormNote>{note}</FormNote>}
        <SubmitButton busy={busy}>Save password</SubmitButton>
      </form>
    </AuthShell>
  );
};

export default UpdatePassword;
