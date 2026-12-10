import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";

/**
 * OAuth providers the sign-in page offers, in display order. Apple is left out
 * on cost (paid developer program); Microsoft for now on setup friction.
 */
export const OAUTH_PROVIDERS = [
  { id: "google", label: "Google" },
  { id: "github", label: "GitHub" },
] as const;

export type OAuthProviderId = (typeof OAUTH_PROVIDERS)[number]["id"];

/** Primary buttons; anything else sits under "Other ways to sign in" with the email code. */
export const PRIMARY_PROVIDERS: OAuthProviderId[] = ["google", "github"];

interface AuthSettings {
  external: Partial<Record<OAuthProviderId | "email", boolean>>;
}

/**
 * Which providers are switched on in the Supabase dashboard. A button for a
 * provider that isn't configured would bounce the user to an error page, so the
 * sign-in page renders only what this reports.
 */
export const useAuthSettings = () =>
  useQuery({
    queryKey: queryKeys.authSettings(),
    queryFn: async (): Promise<AuthSettings> => {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, {
        headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string },
      });
      if (!res.ok) throw new Error(`auth settings: ${res.status}`);
      return res.json();
    },
    staleTime: 60 * 60_000,
  });

/** Same-origin paths only, so ?next= can't send someone off-site after sign-in. */
export const safeNext = (next: string | null): string => {
  // URL parsers drop tabs and newlines, so "/\t/evil.example" would become
  // "//evil.example"; refuse any whitespace or control character outright.
  // eslint-disable-next-line no-control-regex
  if (!next || !next.startsWith("/") || next.startsWith("//") || /[\\\s\u0000-\u001f\u007f]/.test(next)) {
    return "/dashboard";
  }
  return next;
};
