import { OAUTH_PROVIDERS } from "@/lib/authProviders";

export const button =
  "inline-flex h-10 items-center justify-center border border-border px-4 font-mono text-[11px] uppercase tracking-[0.1em] text-foreground transition-colors hover:border-border-hover disabled:opacity-50";
export const solidButton =
  "inline-flex h-10 items-center justify-center bg-foreground px-4 font-mono text-[11px] uppercase tracking-[0.1em] text-background transition-opacity hover:opacity-90 disabled:opacity-50";

/** A sign-in method's display name: "Email code" or the OAuth provider's label. */
export const providerLabel = (provider: string) =>
  provider === "email" ? "Email code" : (OAUTH_PROVIDERS.find((p) => p.id === provider)?.label ?? provider);
