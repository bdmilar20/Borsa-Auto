/**
 * Which panels the dashboard has, what they are called, and which are hidden.
 * Where each one sits is the grid's business (`dashboardGrid.ts`).
 *
 * Pure helpers over the `layout` preference (`{ order, hidden, grid? }`).
 * Stored values may come from an older build (a panel since renamed or removed) or
 * be empty (never customised), so every read goes through `resolveOrder`: unknown
 * ids drop out, panels the stored order does not mention are appended in default
 * order, so a panel added later still shows up for existing users.
 */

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

/** Panels that cannot be hidden: the index chart carries the range selector for the whole page. */
export const LOCKED_PANELS: readonly PanelId[] = ["index"];

const isPanelId = (id: string): id is PanelId => (PANEL_IDS as readonly string[]).includes(id);

export const isLocked = (id: string) => (LOCKED_PANELS as readonly string[]).includes(id);

/** Every panel exactly once: the stored order first (known ids only), then the rest. */
export function resolveOrder(stored: readonly string[] | undefined): PanelId[] {
  const seen = new Set<PanelId>();
  for (const id of stored ?? []) if (isPanelId(id)) seen.add(id);
  for (const id of PANEL_IDS) seen.add(id);
  return [...seen];
}

/** Ordered panels minus the hidden ones. Locked panels are never hidden. */
export function visiblePanels(order: readonly string[] | undefined, hidden: readonly string[] | undefined): PanelId[] {
  const off = new Set(hidden ?? []);
  return resolveOrder(order).filter((id) => isLocked(id) || !off.has(id));
}

/** Add or remove `id` from the hidden list. Locked panels stay visible. */
export function toggleHidden(hidden: readonly string[] | undefined, id: PanelId): string[] {
  const current = (hidden ?? []).filter(isPanelId);
  if (isLocked(id)) return current.filter((h) => h !== id);
  return current.includes(id) ? current.filter((h) => h !== id) : [...current, id];
}

/** The stored shape of "never customised". */
export const DEFAULT_LAYOUT = { order: [] as string[], hidden: [] as string[] };
