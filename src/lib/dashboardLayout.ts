/**
 * Which panels the dashboard has, in what order, and which are hidden.
 *
 * Pure helpers over the `layout` preference (`{ order: string[], hidden: string[] }`).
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

/** Swap a panel with its neighbour. Moving past either end is a no-op. */
export function movePanel(order: readonly string[] | undefined, id: PanelId, direction: -1 | 1): PanelId[] {
  const next = resolveOrder(order);
  const from = next.indexOf(id);
  const to = from + direction;
  if (from === -1 || to < 0 || to >= next.length) return next;
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/**
 * Move the panel at `from` to sit at index `to`, shifting the rest along.
 *
 * Distinct from `movePanel`, which swaps neighbours: dragging a panel four
 * places down should leave the three it passed in their original order, and a
 * sequence of swaps does not do that.
 */
export function reorderPanel(order: readonly string[] | undefined, from: number, to: number): PanelId[] {
  const next = resolveOrder(order);
  if (from === to || from < 0 || from >= next.length || to < 0 || to >= next.length) return next;
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** Add or remove `id` from the hidden list. Locked panels stay visible. */
export function toggleHidden(hidden: readonly string[] | undefined, id: PanelId): string[] {
  const current = (hidden ?? []).filter(isPanelId);
  if (isLocked(id)) return current.filter((h) => h !== id);
  return current.includes(id) ? current.filter((h) => h !== id) : [...current, id];
}

/** The stored shape of "never customised". */
export const DEFAULT_LAYOUT = { order: [] as string[], hidden: [] as string[] };
