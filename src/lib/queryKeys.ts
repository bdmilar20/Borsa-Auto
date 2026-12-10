/**
 * Every React Query key in the app, in one place.
 *
 * Keys are tuples whose first element names the resource; parameters follow
 * in a fixed order. Anything that belongs to a user carries the user id (or
 * "anon"), so one account's cached rows are never served to another after a
 * sign-in switch in the same tab.
 */

type UserId = string | undefined;
const owner = (userId: UserId) => userId ?? "anon";

export const queryKeys = {
  // Market data (public, shared by every user)
  marketModels: () => ["market-models"] as const,
  marketSnapshot: () => ["market-snapshot"] as const,
  modelSales: (slug: string | undefined) => ["model-sales", slug] as const,
  modelSalesHistory: (slug: string | undefined) => ["model-sales-history", slug] as const,
  topSales: (make: string | undefined) => ["top-sales", make] as const,
  collectorIndex: () => ["collector-index"] as const,
  indexSegments: () => ["index-segments"] as const,
  liveAuctions: () => ["live-auctions"] as const,
  auctionResults: (make: string, days: string) => ["auction-results", make, days] as const,
  priceModelTerms: () => ["price-model-terms"] as const,
  modelDrivers: (slug: string | undefined) => ["model-drivers", slug] as const,
  modelPhoto: (slug: string | undefined) => ["model-photo", slug] as const,
  dataQuality: () => ["data-quality"] as const,
  dataFreshness: () => ["data-freshness"] as const,

  // Auth
  authSettings: () => ["auth-settings"] as const,
  identities: (userId: UserId) => ["identities", owner(userId)] as const,
  mfaFactors: (userId: UserId) => ["mfa-factors", owner(userId)] as const,

  // The user's own rows
  preferences: (userId: UserId) => ["preferences", owner(userId)] as const,
  watchlists: (userId: UserId) => ["watchlists", owner(userId)] as const,
  garage: (userId: UserId) => ["garage", owner(userId)] as const,
};
