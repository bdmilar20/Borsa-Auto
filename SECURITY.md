# Security

## Reporting a vulnerability

Please report security issues privately through GitHub's
[private vulnerability reporting](https://github.com/bdmilar20/Borsa-Auto/security/advisories/new)
rather than in a public issue. Include the URL or file, what you did, and what you saw.
Expect an acknowledgement within a few days. This is a one-person project with no bug bounty.

## In scope

- The app at `https://borsa-auto.vercel.app` and the landing site at `https://www.borsaauto.com`
- The Supabase Data API as reached with the public (publishable) key: any way to read another
  user's rows, write market data, or call a function you should not reach
- The Vercel function in `api/`, the GitHub Actions workflows, and this repository's code

## Out of scope

- The publishable Supabase key and project URL. They ship in the client bundle by design;
  row-level security and grants are the boundary, not the key.
- Market data being readable without signing in. Auction results are public on Bring a
  Trailer and are served to anonymous visitors on purpose.
- Denial of service, volumetric attacks, social engineering, and findings in third-party
  services (Supabase, Vercel, GitHub) themselves.

## How it is built

See the Security section of [`docs/PROJECT.md`](docs/PROJECT.md#security).

`supabase/functions/ingest/index.ts` is deployed with `verify_jwt` off; its
`x-ingest-secret` check is the authentication, and it fails closed when the secret or the
check is missing. The service-role key is used only inside the function runtime.
`scripts/checks/data.ts` refuses service-role keys so its contracts test the public grants
and RLS boundary, while `scripts/ingest/supabase.ts` sends its server-only secret in
`apikey` and never in an end-user authorization header.

The two-factor gate in `src/hooks/use-mfa-required.ts` fails open when the assurance level
cannot be read: the app only shows public market data, and the one sensitive server action,
`delete_own_account`, checks the `aal2` claim itself.

Code-level security invariants are kept explicit here: `src/integrations/supabase/client.ts`
uses PKCE for OAuth and a localhost placeholder only when configuration is missing, while
`scripts/ingest/http.ts` retries only repeatable ingest requests and caps server-requested
delays. `RequireAuth` (`src/components/auth/RequireAuth.tsx`) is the gate for signed-in
routes; its development-only `VITE_DEV_AUTH_BYPASS` path is compiled out of production
builds.

The marketing site can link directly to public `/methodology` and `/data`. The public
`/research` index and shareable `/research/:kind/:slug` briefs use public market data.
The root redirects to the gated dashboard and the catch-all 404 is public.

`/login` and `/auth/callback` are public entry points. First-time users can create an
account with Google, GitHub or an email code. Supabase handles the PKCE code exchange,
session persistence in browser localStorage when available, and automatic token refresh.
React subscribes to session changes. The first Supabase auth event ends loading.
`AuthCallback` immediately redirects OAuth errors to
`/login`. Otherwise a session redirects to `safeNext(next)`. Without a session, it redirects
to `/login` only when loading has ended and there is no nonempty `code`. With a code it
keeps waiting even after loading ends.

Settings uses Supabase Auth for the signed-in user's profile, identities, MFA and
sessions. Preferences use the per-user store with local fallback. Account deletion
calls `delete_own_account` for the caller and signs out locally on success.
