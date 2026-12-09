/**
 * Single place to change the details that appear in several spots on the site.
 *
 * CONTACT_EMAIL is a placeholder pointing at the domain you're planning to buy.
 * Until that domain and mailbox exist, either point this at an address you
 * actually read or the footer link will bounce.
 */
export const CONTACT_EMAIL = "hello@borsaauto.com";

export const SITE_NAME = "Borsa Auto";

export const LEGAL_ENTITY = "Borsa Auto";

/** Shown in the footer copyright line. */
export const FOUNDED_YEAR = 2026;

/**
 * The app lives on its own origin; the session (and so login) belongs there.
 * Override with VITE_APP_URL when the app moves to a custom domain.
 */
export const APP_URL = (import.meta.env.VITE_APP_URL as string | undefined) ?? "https://borsa-auto.vercel.app";

export const LOGIN_URL = `${APP_URL}/login`;
export const SIGNUP_URL = `${APP_URL}/login?mode=signup`;
export const METHODOLOGY_URL = `${APP_URL}/methodology`;
export const DASHBOARD_URL = `${APP_URL}/dashboard`;

/** The marketing site's own origin: the app links here for Privacy and Terms. */
export const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined) ?? "https://www.borsaauto.com";
export const PRIVACY_URL = `${SITE_URL}/privacy`;
export const TERMS_URL = `${SITE_URL}/terms`;

/** Where the index's raw results come from; credited in the footer and methodology. */
export const DATA_SOURCE_NAME = "Bring a Trailer";
export const DATA_SOURCE_URL = "https://bringatrailer.com/auctions/results/";
