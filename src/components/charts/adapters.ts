import type { MarketModel } from "@/lib/marketModel";
import { monthLabelToIso } from "@/lib/timeAxis";
import { formatPct, formatUsd, formatUsdCompact } from "@/lib/marketMetrics";
import type { ChartPoint, ValueFormat } from "./types";

/** A model's monthly history as ISO-dated chart points. */
export const modelPoints = (model: Pick<MarketModel, "priceHistory" | "monthLabels">): ChartPoint[] =>
  model.priceHistory.map((v, i) => ({ t: monthLabelToIso(model.monthLabels[i]), v }));

export const USD_FORMAT: ValueFormat = { axis: formatUsdCompact, value: formatUsd };

export const INDEX_FORMAT: ValueFormat = {
  axis: (v) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1)),
  value: (v) => v.toFixed(2),
};

const signedWhole = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v))}%`;

export const PERCENT_FORMAT: ValueFormat = { axis: signedWhole, value: formatPct };
