import { useEffect } from "react";
import { Link } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import PreferencesForm from "@/components/onboarding/PreferencesForm";
import DeleteAccount from "@/components/settings/DeleteAccount";
import Profile from "@/components/settings/Profile";
import Sessions from "@/components/settings/Sessions";
import SettingsSection from "@/components/settings/SettingsSection";
import SignInMethods from "@/components/settings/SignInMethods";
import TwoFactor from "@/components/settings/TwoFactor";
import { solidButton } from "@/components/settings/settingsUi";
import { useAuth } from "@/lib/useAuth";

/* Account settings. Every action here is a supabase-js call against the
   signed-in user's own record; nothing needs a server of ours except account
   deletion, which goes through the `delete_own_account` RPC. */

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
          <SettingsSection
            id="preferences"
            title="Preferences"
            description="What you follow and how the dashboard opens. The same answers as the welcome questions; changes save as you make them."
          >
            <PreferencesForm />
          </SettingsSection>
          {signedIn ? (
            <>
              <SettingsSection
                id="profile"
                title="Profile"
                description="Your name and picture come from the account you signed in with. Change the name here."
              >
                <Profile />
              </SettingsSection>
              <SettingsSection
                id="methods"
                title="Sign-in methods"
                description="Connect more than one so you can still get in if you lose access to one."
              >
                <SignInMethods />
              </SettingsSection>
              <SettingsSection
                id="two-factor"
                title="Two-factor authentication"
                description="Ask for a code from your authenticator app each time you sign in."
              >
                <TwoFactor />
              </SettingsSection>
              <SettingsSection
                id="sessions"
                title="Sessions"
                description="Sign out everywhere, including other browsers and devices."
              >
                <Sessions />
              </SettingsSection>
              <SettingsSection
                id="delete"
                title="Delete account"
                description="Permanently removes your account and sign-in methods. This can't be undone."
              >
                <DeleteAccount />
              </SettingsSection>
            </>
          ) : (
            <SettingsSection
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
            </SettingsSection>
          )}
        </div>
      </div>
    </AppLayout>
  );
};

export default Settings;
