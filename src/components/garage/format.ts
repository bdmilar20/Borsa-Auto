import { formatUsd } from "@/lib/marketMetrics";

export const signedUsd = (amount: number): string => `${amount >= 0 ? "+" : "−"}${formatUsd(Math.abs(amount))}`;

export const formatPurchaseDate = (iso: string | null): string => {
  if (!iso || !/^\d{4}-\d{2}/.test(iso)) return "";
  const [y, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
};
