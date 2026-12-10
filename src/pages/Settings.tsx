import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { UserIdentity } from "@supabase/supabase-js";
import AppLayout from "@/components/layout/AppLayout";
import { Field, FormNote } from "@/components/auth/AuthShell";
import ProviderIcon from "@/components/auth/ProviderIcon";
import PreferencesForm from "@/components/onboarding/PreferencesForm";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/useAuth";
import { queryKeys } from "@/lib/queryKeys";
import {
  OAUTH_PROVIDERS,
  useAuthSettings,
  type OAuthProviderId,
} from "@/lib/authProviders";

/* Account settings. Every action here is a supabase-js call against the
   signed-in user's own record; nothing needs a server of ours except account
   deletion, which goes through the `delete_own_account` RPC. */

const button =
  "inline-flex h-10 items-center justify-center border border-border px-4 font-mono text-[11px] uppercase tracking-[0.1em] text-foreground transition-colors hover:border-border-hover disabled:opacity-50";
const solidButton =
  "inline-flex h-10 items-center justify-center bg-foreground px-4 font-mono text-[11px] uppercase tracking-[0.1em] text-background transition-opacity hover:opacity-90 disabled:opacity-50";

const Section = ({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) => (
  <section
    aria-labelledby={id}
    className="grid gap-6 border-t border-border py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16"
  >
    <div>
      <h2 id={id} className="text-base font-semibold text-foreground">
        {title}
      </h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {description}
      </p>
    </div>
    <div className="min-w-0 max-w-2xl">{children}</div>
  </section>
);

const providerLabel = (provider: string) =>
  provider === "email"
    ? "Email code"
    : (OAUTH_PROVIDERS.find((p) => p.id === provider)?.label ?? provider);

// ---------------------------------------------------------------------------

const Profile = () => {
  const { session } = useAuth();
  const user = session!.user;
  const meta = user.user_metadata ?? {};
  const [name, setName] = useState<string>(meta.full_name ?? meta.name ?? "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const avatar: string | undefined = meta.avatar_url ?? meta.picture;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({
      data: { full_name: name.trim() },
    });
    setBusy(false);
    setNote(error ? error.message : "Saved.");
  };

  return (
    <form onSubmit={save} className="space-y-5">
      <div className="flex items-center gap-4">
        {avatar ? (
          <img
            src={avatar}
            alt=""
            referrerPolicy="no-referrer"
            className="h-14 w-14 border border-border object-cover"
          />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center border border-border font-mono text-lg text-muted-foreground">
            {(name || user.email || "?").charAt(0).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm text-foreground">
            {name || "No name set"}
          </p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
        </div>
      </div>
      <Field
        label="Name"
        name="name"
        autoComplete="name"
        maxLength={80}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      {note && <FormNote>{note}</FormNote>}
      <button type="submit" disabled={busy} className={solidButton}>
        {busy ? "Saving…" : "Save"}
      </button>
    </form>
  );
};

// ---------------------------------------------------------------------------

const SignInMethods = () => {
  const { session } = useAuth();
  const identitiesKey = queryKeys.identities(session?.user.id);
  const { data: settings } = useAuthSettings();
  const queryClient = useQueryClient();
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const { data: identities = [] } = useQuery({
    queryKey: identitiesKey,
    queryFn: async (): Promise<UserIdentity[]> => {
      const { data, error } = await supabase.auth.getUserIdentities();
      if (error) throw error;
      return data.identities;
    },
  });

  const linked = new Set(identities.map((i) => i.provider));
  const connectable = OAUTH_PROVIDERS.filter(
    (p) => settings?.external?.[p.id] && !linked.has(p.id),
  );

  const connect = async (provider: OAuthProviderId) => {
    setBusy(provider);
    const { error } = await supabase.auth.linkIdentity({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=/settings`,
      },
    });
    if (error) {
      setNote(error.message);
      setBusy(null);
    }
  };

  const disconnect = async (identity: UserIdentity) => {
    setBusy(identity.provider);
    const { error } = await supabase.auth.unlinkIdentity(identity);
    if (!error) await supabase.auth.refreshSession();
    setBusy(null);
    setNote(error ? error.message : null);
    queryClient.invalidateQueries({ queryKey: identitiesKey });
  };

  return (
    <div className="space-y-3">
      {identities.map((identity) => (
        <div
          key={identity.identity_id}
          className="flex items-center justify-between gap-4 border border-border bg-surface px-4 py-3"
        >
          <div className="flex min-w-0 items-center gap-3">
            {identity.provider === "email" ? (
              <span className="w-[18px] text-center font-mono text-xs text-muted-foreground">
                @
              </span>
            ) : (
              <ProviderIcon id={identity.provider as OAuthProviderId} />
            )}
            <div className="min-w-0">
              <p className="text-sm text-foreground">
                {providerLabel(identity.provider)}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {identity.identity_data?.email as string}
              </p>
            </div>
          </div>
          {/* The last method can't go: the account would have no way in. */}
          {identities.length > 1 && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => disconnect(identity)}
              className={button}
            >
              Disconnect
            </button>
          )}
        </div>
      ))}
      {connectable.map((p) => (
        <div
          key={p.id}
          className="flex items-center justify-between gap-4 border border-dashed border-border px-4 py-3"
        >
          <div className="flex items-center gap-3">
            <ProviderIcon id={p.id} />
            <p className="text-sm text-muted-foreground">{p.label}</p>
          </div>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => connect(p.id)}
            className={button}
          >
            Connect
          </button>
        </div>
      ))}
      {note && <FormNote>{note}</FormNote>}
    </div>
  );
};

// ---------------------------------------------------------------------------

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
  const { data: factors } = useQuery({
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
    // A factor abandoned mid-setup blocks a new one; clear it first.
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
        {/* qr_code is an SVG data URL generated by Supabase. White ground so phone cameras can read it. */}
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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 border border-border bg-surface px-4 py-3">
        <div>
          <p className="text-sm text-foreground">Authenticator app</p>
          <p className="text-xs text-muted-foreground">
            {verified ? "On" : "Off"}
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
        ) : (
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

// ---------------------------------------------------------------------------

const Sessions = () => {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  // Only leave the page once the server has revoked every session; otherwise
  // the user would be told they are signed out everywhere when they are not.
  const signOutEverywhere = async () => {
    setBusy(true);
    setNote(null);
    const { error } = await supabase.auth.signOut({ scope: "global" });
    if (error) {
      setBusy(false);
      return setNote(error.message);
    }
    navigate("/login", { replace: true });
  };

  return (
    <div className="space-y-4">
      <button
        type="button"
        disabled={busy}
        onClick={signOutEverywhere}
        className={button}
      >
        Sign out of all devices
      </button>
      {note && <FormNote>{note}</FormNote>}
    </div>
  );
};

const DeleteAccount = () => {
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const destroy = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.rpc("delete_own_account");
    if (error) {
      setBusy(false);
      return setNote(error.message);
    }
    // The user row is gone server-side; drop the local tokens too.
    await supabase.auth.signOut({ scope: "local" });
    navigate("/login", { replace: true });
  };

  return (
    <form onSubmit={destroy} className="space-y-4">
      <Field
        label='Type "delete" to confirm'
        name="confirm"
        autoComplete="off"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
      />
      {note && <FormNote>{note}</FormNote>}
      <button
        type="submit"
        disabled={busy || confirm.trim().toLowerCase() !== "delete"}
        className={button}
      >
        Delete my account
      </button>
    </form>
  );
};

// ---------------------------------------------------------------------------

const Settings = () => {
  const { session } = useAuth();
  const signedIn = Boolean(session);
  useEffect(() => {
    document.title = "Settings · Borsa Auto";
  }, []);

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl">
        <h1 className="font-display text-[32px] leading-tight text-foreground">
          Settings
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your preferences, profile, how you sign in, and your account.
        </p>
        <div className="mt-8">
          <Section
            id="preferences"
            title="Preferences"
            description="What you follow and how the dashboard opens. The same answers as the welcome questions; changes save as you make them."
          >
            <PreferencesForm />
          </Section>
          {signedIn ? (
            <>
              <Section
                id="profile"
                title="Profile"
                description="Your name and picture come from the account you signed in with. Change the name here."
              >
                <Profile />
              </Section>
              <Section
                id="methods"
                title="Sign-in methods"
                description="Connect more than one so you can still get in if you lose access to one."
              >
                <SignInMethods />
              </Section>
              <Section
                id="two-factor"
                title="Two-factor authentication"
                description="Ask for a code from your authenticator app each time you sign in."
              >
                <TwoFactor />
              </Section>
              <Section
                id="sessions"
                title="Sessions"
                description="Sign out everywhere, including other browsers and devices."
              >
                <Sessions />
              </Section>
              <Section
                id="delete"
                title="Delete account"
                description="Permanently removes your account and sign-in methods. This can't be undone."
              >
                <DeleteAccount />
              </Section>
            </>
          ) : (
            <Section
              id="account"
              title="Account"
              description="Profile, sign-in methods, two-factor authentication and sessions."
            >
              <div className="border border-border bg-surface px-5 py-6">
                <p className="text-sm text-foreground">
                  Sign in to manage your account
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Your preferences above work without an account. Everything
                  else lives with your sign-in.
                </p>
                <Link
                  to="/login?next=/settings"
                  className={`${solidButton} mt-4`}
                >
                  Sign in
                </Link>
              </div>
            </Section>
          )}
        </div>
      </div>
    </AppLayout>
  );
};

export default Settings;
