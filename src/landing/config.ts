/**
 * Details that appear in several places on the site. CONTACT_EMAIL is the
 * footer's Contact link and the address the terms give for questions.
 */
export const CONTACT_EMAIL = "hello@borsaauto.com";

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
/** Public app pages: readable without an account. */
export const RESEARCH_URL = `${APP_URL}/research`;
export const MARKET_BRIEF_URL = `${APP_URL}/research/market/latest`;
export const DATA_QUALITY_URL = `${APP_URL}/data`;

/** The marketing site's own origin: the app links here for Privacy and Terms. */
export const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined) ?? "https://www.borsaauto.com";
export const PRIVACY_URL = `${SITE_URL}/privacy`;
export const TERMS_URL = `${SITE_URL}/terms`;

/** Where the index's raw results come from; credited in the footer and methodology. */
export const DATA_SOURCE_NAME = "Bring a Trailer";
export const DATA_SOURCE_URL = "https://bringatrailer.com/auctions/results/";
