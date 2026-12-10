/**
 * Record a failure the UI has already handled (shown a message, fallen back).
 * The page keeps working, but the cause is not thrown away: it goes to the
 * console today, and to an error tracker if one is added, from this one place.
 */
export function reportError(context: string, error: unknown): void {
  console.error(`[${context}]`, error);
}
