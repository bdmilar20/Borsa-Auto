import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";

export const OAUTH_PROVIDERS = [
  { id: "google", label: "Google" },
  { id: "github", label: "GitHub" },
] as const;

export type OAuthProviderId = (typeof OAUTH_PROVIDERS)[number]["id"];

export const PRIMARY_PROVIDERS: OAuthProviderId[] = ["google", "github"];

interface AuthSettings {
  external: Partial<Record<OAuthProviderId | "email", boolean>>;
}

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

const hasControlCharacter = (text: string): boolean =>
  [...text].some((ch) => {
    const code = ch.charCodeAt(0);
    return code <= 0x1f || code === 0x7f;
  });

export const safeNext = (next: string | null): string => {
  if (!next || !next.startsWith("/") || next.startsWith("//") || /[\\\s]/.test(next) || hasControlCharacter(next)) {
    return "/dashboard";
  }
  return next;
};
