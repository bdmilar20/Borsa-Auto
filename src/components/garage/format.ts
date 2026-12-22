import { formatUsd } from "@/lib/marketMetrics";
import { formatMonthOf } from "@/lib/timeAxis";

export const signedUsd = (amount: number): string => `${amount >= 0 ? "+" : "−"}${formatUsd(Math.abs(amount))}`;

export const formatPurchaseDate = (iso: string | null): string => (iso ? formatMonthOf(iso) : "");
