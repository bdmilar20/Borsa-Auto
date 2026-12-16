
import type { Scope } from "@/lib/researchBrief";

type UserId = string | undefined;
type ScopeArg = Pick<Scope, "kind" | "key"> | null;
const owner = (userId: UserId) => userId ?? "anon";

export const queryKeys = {
  marketModels: () => ["market-models"] as const,
  marketSnapshot: () => ["market-snapshot"] as const,
  dormantModel: (slug: string) => ["dormant-model", slug] as const,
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
  modelPhotos: () => ["model-photos"] as const,
  dataQuality: () => ["data-quality"] as const,
  dataFreshness: () => ["data-freshness"] as const,
  dataCoverage: () => ["data-coverage"] as const,

  research: {
    summary: () => ["research", "summary"] as const,
    stats: (scope: ScopeArg) => ["research", "stats", scope?.kind, scope?.key] as const,
    makeIndex: (makes?: string[]) => ["research", "make-index", makes?.join("|") ?? "all"] as const,
    topSales: (scope: ScopeArg, month?: string) =>
      ["research", "top", scope?.kind, scope?.key, month ?? "ttm"] as const,
    bands: (scope: ScopeArg, month?: string) => ["research", "bands", scope?.kind, scope?.key, month ?? "ttm"] as const,
    members: (scope: ScopeArg) => ["research", "members", scope?.kind, scope?.key] as const,
    moverModels: (make?: string) => ["research", "mover-models", make ?? "all"] as const,
  },

  authSettings: () => ["auth-settings"] as const,
  identities: (userId: UserId) => ["identities", owner(userId)] as const,
  mfaFactors: (userId: UserId) => ["mfa-factors", owner(userId)] as const,

  preferences: (userId: UserId) => ["preferences", owner(userId)] as const,
  watchlists: (userId: UserId) => ["watchlists", owner(userId)] as const,
  garage: (userId: UserId) => ["garage", owner(userId)] as const,
};
