import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type UserIdentity } from "@supabase/supabase-js";
import { FormNote } from "@/components/auth/AuthShell";
import PanelMessage from "@/components/shared/PanelMessage";
import ProviderIcon from "@/components/auth/ProviderIcon";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/useAuth";
import { queryKeys } from "@/lib/queryKeys";
import { OAUTH_PROVIDERS, useAuthSettings, type OAuthProviderId } from "@/lib/authProviders";
import { button, providerLabel } from "./settingsUi";

const SignInMethods = () => {
  const { session } = useAuth();
  const identitiesKey = queryKeys.identities(session?.user.id);
  const { data: settings } = useAuthSettings();
  const queryClient = useQueryClient();
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const { data: identities = [], isPending, isLoadingError } = useQuery({
    queryKey: identitiesKey,
    queryFn: async (): Promise<UserIdentity[]> => {
      const { data, error } = await supabase.auth.getUserIdentities();
      if (error) throw error;
      return data.identities;
    },
  });

  const linked = new Set(identities.map((i) => i.provider));
  const connectable = OAUTH_PROVIDERS.filter(
    (p) => !isLoadingError && settings?.external?.[p.id] && !linked.has(p.id),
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

  if (isPending) return <PanelMessage busy>Loading sign-in methods…</PanelMessage>;

  return (
    <div className="space-y-3">
      {isLoadingError && <PanelMessage>Your sign-in methods are unavailable right now.</PanelMessage>}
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

export default SignInMethods;
