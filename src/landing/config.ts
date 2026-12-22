export const CONTACT_EMAIL = "hello@borsaauto.com";

export const LEGAL_ENTITY = "Borsa Auto";

export const FOUNDED_YEAR = 2026;

export const APP_URL = (import.meta.env.VITE_APP_URL as string | undefined) ?? "https://borsa-auto.vercel.app";

export const LOGIN_URL = `${APP_URL}/login`;
export const SIGNUP_URL = `${APP_URL}/login?mode=signup`;
export const METHODOLOGY_URL = `${APP_URL}/methodology`;
export const DASHBOARD_URL = `${APP_URL}/dashboard`;
export const RESEARCH_URL = `${APP_URL}/research`;
export const MARKET_BRIEF_URL = `${APP_URL}/research/market/latest`;
export const DATA_QUALITY_URL = `${APP_URL}/data`;

export const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined) ?? "https://www.borsaauto.com";
export const PRIVACY_URL = `${SITE_URL}/privacy`;
export const TERMS_URL = `${SITE_URL}/terms`;

export const DATA_SOURCE_NAME = "Bring a Trailer";
export const DATA_SOURCE_URL = "https://bringatrailer.com/auctions/results/";
