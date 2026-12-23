
export const PANEL_IDS = ["index", "watchlist", "movers", "indexes", "heatmap", "screener"] as const;
export type PanelId = (typeof PANEL_IDS)[number];

export const PANEL_TITLES: Record<PanelId, string> = {
  index: "Collector Car Index",
  watchlist: "Watchlist",
  movers: "Market movers",
  indexes: "Segment indexes",
  heatmap: "Market heat map",
  screener: "Market screener",
};

export const LOCKED_PANELS: readonly PanelId[] = ["index"];

export const isPanelId = (id: unknown): id is PanelId => PANEL_IDS.some((known) => known === id);

export const isLocked = (id: string) => (LOCKED_PANELS as readonly string[]).includes(id);

export function resolveOrder(stored: readonly string[] | undefined): PanelId[] {
  const seen = new Set<PanelId>();
  for (const id of stored ?? []) if (isPanelId(id)) seen.add(id);
  for (const id of PANEL_IDS) seen.add(id);
  return [...seen];
}

export function visiblePanels(order: readonly string[] | undefined, hidden: readonly string[] | undefined): PanelId[] {
  const off = new Set(hidden ?? []);
  return resolveOrder(order).filter((id) => isLocked(id) || !off.has(id));
}

export function toggleHidden(hidden: readonly string[] | undefined, id: PanelId): string[] {
  const current = (hidden ?? []).filter(isPanelId);
  if (isLocked(id)) return current.filter((h) => h !== id);
  return current.includes(id) ? current.filter((h) => h !== id) : [...current, id];
}

export const DEFAULT_LAYOUT = { order: [] as string[], hidden: [] as string[] };
