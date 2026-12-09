import { formatUsd } from "@/lib/marketMetrics";

/** `+$12,000` / `−$3,000`, with the same true minus sign `formatPct` uses. */
export const signedUsd = (amount: number): string => `${amount >= 0 ? "+" : "−"}${formatUsd(Math.abs(amount))}`;

/** `Mar 2022` from an ISO date; empty for anything else. */
export const formatPurchaseDate = (iso: string | null): string => {
  if (!iso || !/^\d{4}-\d{2}/.test(iso)) return "";
  const [y, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
};
