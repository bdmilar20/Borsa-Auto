import type { MarketModel } from "@/lib/marketModel";
import { monthLabelToIso } from "@/lib/timeAxis";
import { formatPct, formatUsd, formatUsdCompact } from "@/lib/marketMetrics";
import { decimalsForStep } from "./niceTicks";
import type { ChartPoint, ValueFormat } from "./types";

/** A model's monthly history as ISO-dated chart points. */
export const modelPoints = (model: Pick<MarketModel, "priceHistory" | "monthLabels" | "sampleSizes">): ChartPoint[] =>
  model.priceHistory.map((v, i) => ({
    t: monthLabelToIso(model.monthLabels[i]),
    v,
    // 0 where the price was carried over a gap, so a carried end is thin too.
    ...(model.sampleSizes ? { n: model.sampleSizes[i] ?? 0 } : {}),
  }));

/** Dollars: whole dollars under a $1k step, otherwise k/M with just enough decimals. */
const usdAxisAt = (v: number, step: number): string => {
  if (step < 1_000) return formatUsd(v);
  const unit = Math.abs(v) >= 1_000_000 || step >= 1_000_000 ? 1_000_000 : 1_000;
  const d = decimalsForStep(step / unit);
  return `${v < 0 ? "−" : ""}$${Math.abs(v / unit).toFixed(d)}${unit === 1_000_000 ? "M" : "k"}`;
};

export const USD_FORMAT: ValueFormat = { axis: formatUsdCompact, axisAt: usdAxisAt, value: formatUsd };

export const INDEX_FORMAT: ValueFormat = {
  axis: (v) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1)),
  axisAt: (v, step) => v.toFixed(decimalsForStep(step)),
  value: (v) => v.toFixed(2),
};

const signedPct = (v: number, d: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(d)}%`;

export const PERCENT_FORMAT: ValueFormat = {
  axis: (v) => signedPct(Math.round(v), 0),
  axisAt: (v, step) => signedPct(v, decimalsForStep(step)),
  value: formatPct,
};
