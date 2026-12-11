/**
 * BaT names its milestone lots "Lot #250,000: 1985 Ferrari 288 GTO". Cut short
 * in a narrow cell, "Lot #250,000" reads as a price, so callers lead with the
 * car and print the lot number after it, without the thousands comma.
 */
const LOT_PREFIX = /^Lot #([\d,]+):\s*/;

export interface SaleTitle {
  /** The title without its lot prefix. */
  name: string;
  /** "250000", or null when the title has no lot prefix. */
  lot: string | null;
}

export function splitLotTitle(title: string): SaleTitle {
  const m = LOT_PREFIX.exec(title);
  if (!m) return { name: title, lot: null };
  return { name: title.slice(m[0].length) || title, lot: m[1].replace(/,/g, "") };
}

/** "Jul 7, 2026" from a sale date ("2026-07-07"), read as a UTC calendar date. */
export function formatSaleDate(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "1985 Ferrari 288 GTO · Jul 7, 2026 · lot 250000": car first, so truncation keeps what matters. */
export function saleNote(title: string, soldDate: string | null): string {
  const { name, lot } = splitLotTitle(title);
  return [name, soldDate ? formatSaleDate(soldDate) : null, lot ? `lot ${lot}` : null].filter(Boolean).join(" · ");
}
