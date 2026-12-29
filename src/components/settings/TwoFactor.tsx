import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Field, FormNote } from "@/components/auth/AuthShell";
import PanelMessage from "@/components/shared/PanelMessage";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/useAuth";
import { queryKeys } from "@/lib/queryKeys";
import { button, solidButton } from "./settingsUi";

const TwoFactor = () => {
  const queryClient = useQueryClient();
  const [enrolling, setEnrolling] = useState<{
    id: string;
    qr: string;
    secret: string;
  } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const { session } = useAuth();
  const factorsKey = queryKeys.mfaFactors(session?.user.id);
  const { data: factors, isPending } = useQuery({
    queryKey: factorsKey,
    queryFn: async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      return data;
    },
  });
  const verified = factors?.totp.find((f) => f.status === "verified");
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: factorsKey });

  const start = async () => {
    setBusy(true);
    setNote(null);
    for (const f of factors?.all.filter((f) => f.status === "unverified") ??
      []) {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      issuer: "Borsa Auto",
    });
    setBusy(false);
    if (error) return setNote(error.message);
    setEnrolling({
      id: data.id,
      qr: data.totp.qr_code,
      secret: data.totp.secret,
    });
  };

  const confirm = async (event: FormEvent) => {
    event.preventDefault();
    if (!enrolling) return;
    setBusy(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: enrolling.id,
      code: code.trim(),
    });
    setBusy(false);
    if (error) return setNote(error.message);
    setEnrolling(null);
    setCode("");
    setNote("Two-factor authentication is on.");
    refresh();
  };

  const remove = async () => {
    if (!verified) return;
    setBusy(true);
    const { error } = await supabase.auth.mfa.unenroll({
      factorId: verified.id,
    });
    if (!error) await supabase.auth.refreshSession();
    setBusy(false);
    setNote(error ? error.message : "Two-factor authentication is off.");
    refresh();
  };

  if (enrolling) {
    return (
      <form onSubmit={confirm} className="space-y-5">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Scan this with an authenticator app such as 1Password, Google
          Authenticator or Authy, then enter the code it shows.
        </p>
        <img
          src={enrolling.qr}
          alt="Authenticator QR code"
          className="h-44 w-44 bg-white p-2"
        />
        <p className="break-all font-mono text-xs text-muted-foreground">
          Or enter this key: {enrolling.secret}
        </p>
        <Field
          label="Code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          className="tracking-[0.4em]"
        />
        {note && <FormNote>{note}</FormNote>}
        <div className="flex gap-3">
          <button type="submit" disabled={busy} className={solidButton}>
            Turn on
          </button>
          <button
            type="button"
            onClick={() => {
              setEnrolling(null);
              setNote(null);
            }}
            className={button}
          >
            Cancel
          </button>
        </div>
      </form>
    );
  }

  if (isPending) return <PanelMessage busy>Loading two-factor…</PanelMessage>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 border border-border bg-surface px-4 py-3">
        <div>
          <p className="text-sm text-foreground">Authenticator app</p>
          <p className="text-xs text-muted-foreground">
            {!factors ? "Unavailable right now" : verified ? "On" : "Off"}
          </p>
        </div>
        {verified ? (
          <button
            type="button"
            disabled={busy}
            onClick={remove}
            className={button}
          >
            Turn off
          </button>
        ) : factors && (
          <button
            type="button"
            disabled={busy}
            onClick={start}
            className={solidButton}
          >
            Set up
          </button>
        )}
      </div>
      {note && <FormNote>{note}</FormNote>}
    </div>
  );
};

export default TwoFactor;
