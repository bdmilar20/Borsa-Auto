/**
 * The two-to-four sentence summary at the top of a research brief.
 *
 * Deterministic templating over the brief's own figures: no model writes it, and
 * every number in it is a number shown elsewhere on the same page. Each sentence
 * has a precondition and is left out when the data cannot support it, so the
 * narrative says less rather than something false:
 *
 *  1. Index level and trend: only when the scope's index is reliable (see
 *     `isIndexReliable`). Otherwise one sentence says why it is not quoted.
 *  2. Volume and sell-through, compared with a year earlier only when both
 *     periods hold `MIN_COMPARE_SALES` sales.
 *  3. Median price (same comparison rule) and the top sale.
 *  4. The biggest riser and faller, only when an eligible model moved that way.
 *
 * Movements under half a percent read "little changed" rather than as a
 * direction, so rounding noise is never narrated as a trend.
 */

import { formatUsd, formatCount } from "@/lib/marketMetrics";

export interface NarrativeMover {
  name: string;
  /** Percent change, from `changeOver`. */
  change: number;
}

export interface NarrativeFacts {
  /** "Porsche", "Blue Chip models", "the collector car market". */
  subject: string;
  /** `ttm`: the twelve months to `asOf`. `month`: the calendar month `asOf`. */
  period: "ttm" | "month";
  /** "November 2026". */
  asOfLabel: string;
  /** "November 2025": the comparison period's label, used by `month` briefs. */
  priorLabel?: string;
  /**
   * Null when the scope has no index at all. `reliable: false` means it exists
   * but its basket is too thin to quote.
   */
  index: {
    name: string;
    reliable: boolean;
    level: number;
    change1y: number | null;
    change5y: number | null;
  } | null;
  sold: number;
  /** Percent change in sales count against the prior period; null when not comparable. */
  soldChange: number | null;
  /** 0-100. */
  sellThrough: number | null;
  priorSellThrough: number | null;
  median: number | null;
  medianChange: number | null;
  topSale: { name: string; price: number } | null;
  gainer: NarrativeMover | null;
  loser: NarrativeMover | null;
  /** "the year", "three months". */
  moverWindow: string;
}

/** Below this magnitude, in percent, a change is "little changed". */
export const FLAT_BAND = 0.5;

const pct = (v: number) => `${Math.abs(v).toFixed(1)}%`;
const signed = (v: number) => `${v >= 0 ? "+" : "−"}${pct(v)}`;

/** "up 4.2%", "down 3.1%", "little changed". */
export const movement = (v: number): string =>
  Math.abs(v) < FLAT_BAND ? "little changed" : `${v > 0 ? "up" : "down"} ${pct(v)}`;

const count = (n: number) => formatCount(n);

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "a 1973 Porsche 911", "an Aston Martin DB5", "an 1898 ...": by sound, for names that start with a year or a make. */
export const withArticle = (name: string): string =>
  /^(8|11|18)\d|^[aeiou]/i.test(name) ? `an ${name}` : `a ${name}`;

function indexSentence(f: NarrativeFacts): string | null {
  const idx = f.index;
  if (!idx) return null;
  if (!idx.reliable) {
    return `Too few ${f.subject} models sell often enough each month for a stable index, so this brief reports sales and prices only.`;
  }
  const parts = [`The ${idx.name} stood at ${idx.level.toFixed(2)} in ${f.asOfLabel}`];
  if (idx.change1y != null) {
    const year = `${movement(idx.change1y)} over the year`;
    parts.push(
      idx.change5y != null ? `${year} and ${movement(idx.change5y)} over five years` : year,
    );
  }
  return `${parts.join(", ")}.`;
}

function volumeSentence(f: NarrativeFacts): string {
  const when = f.period === "ttm" ? `in the twelve months to ${f.asOfLabel}` : `in ${f.asOfLabel}`;
  const prior = f.period === "ttm" ? "the year before" : (f.priorLabel ?? "a year earlier");
  let s = `${count(f.sold)} ${f.sold === 1 ? "car" : "cars"} sold ${when}`;
  if (f.soldChange != null) {
    s +=
      Math.abs(f.soldChange) < 1
        ? `, about as many as ${prior}`
        : `, ${pct(f.soldChange)} ${f.soldChange > 0 ? "more" : "fewer"} than ${prior}`;
  }
  if (f.sellThrough != null) {
    s += `, and ${Math.round(f.sellThrough)}% of lots offered found a buyer`;
    if (f.priorSellThrough != null && f.soldChange != null) {
      s += ` (${Math.round(f.priorSellThrough)}% ${f.period === "ttm" ? "a year earlier" : `in ${prior}`})`;
    }
  }
  return `${s}.`;
}

function priceSentence(f: NarrativeFacts): string | null {
  if (f.median == null) return null;
  const prior = f.period === "ttm" ? "the year before" : (f.priorLabel ?? "a year earlier");
  let s = `The median sale was ${formatUsd(f.median)}`;
  if (f.medianChange != null) {
    s +=
      Math.abs(f.medianChange) < FLAT_BAND
        ? `, little changed on ${prior}`
        : `, ${movement(f.medianChange)} on ${prior}`;
  }
  if (f.topSale) s += `; the top sale was ${withArticle(f.topSale.name)} at ${formatUsd(f.topSale.price)}`;
  return `${s}.`;
}

function moversSentence(f: NarrativeFacts): string | null {
  const g = f.gainer && f.gainer.change > 0 ? f.gainer : null;
  const l = f.loser && f.loser.change < 0 ? f.loser : null;
  if (!g && !l) return null;
  const lead = "Among models with enough sales to measure,";
  if (g && l) {
    return `${lead} the ${g.name} rose most (${signed(g.change)}) and the ${l.name} fell most (${signed(l.change)}) over ${f.moverWindow}.`;
  }
  if (g) return `${lead} the ${g.name} rose most (${signed(g.change)}) over ${f.moverWindow}, and none fell.`;
  if (!l) throw new Error("Mover sentence has neither a gainer nor a loser");
  return `${lead} the ${l.name} fell most (${signed(l.change)}) over ${f.moverWindow}, and none rose.`;
}

/** The brief's summary as sentences, at most four. */
export function briefNarrative(f: NarrativeFacts): string[] {
  if (f.sold === 0) {
    const when = f.period === "ttm" ? `in the twelve months to ${f.asOfLabel}` : `in ${f.asOfLabel}`;
    return [`${capitalise(f.subject)} recorded no sales ${when}.`];
  }
  return [indexSentence(f), volumeSentence(f), priceSentence(f), moversSentence(f)].filter(
    (s): s is string => s !== null,
  );
}
