const LOT_PREFIX = /^Lot #([\d,]+):\s*/;

export interface SaleTitle {
  name: string;
  lot: string | null;
}

export function splitLotTitle(title: string): SaleTitle {
  const m = LOT_PREFIX.exec(title);
  if (!m) return { name: title, lot: null };
  return { name: title.slice(m[0].length) || title, lot: m[1].replace(/,/g, "") };
}

export function formatSaleDate(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function saleNote(title: string, soldDate: string | null): string {
  const { name, lot } = splitLotTitle(title);
  return [name, soldDate ? formatSaleDate(soldDate) : null, lot ? `lot ${lot}` : null].filter(Boolean).join(" · ");
}
