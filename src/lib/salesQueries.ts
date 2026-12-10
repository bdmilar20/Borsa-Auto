import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { queryKeys } from "@/lib/queryKeys";
import type { AuctionSale } from "@/lib/marketModel";

/**
 * A model's full sales history for the car page: the dots on the price chart,
 * the monthly counts behind the volume bars and the 12-month stat strip.
 *
 * `useModelSales` (auctionsQueries) returns only the latest 50 results, which for
 * a busy model covers a few months. This reads up to five years, paged like
 * `fetchMarketModels`, so the strip's dollar volume is a true 12-month total.
 *
 * Only priced sales (`is_priced`): the ones the model's median is computed from.
 * A restomod or a parts lot filed under the model would otherwise sit far off
 * the line it is drawn against, and become the strip's "top" sale.
 */

const COLUMNS = "id, title, year, make, model, sold_price_usd, sold_date, outcome, mileage, url";
const PAGE_SIZE = 1000;
/** Guard against an unbounded read; no model has this many results in five years. */
const MAX_PAGES = 5;
const HISTORY_DAYS = 365 * 5 + 31;
const STALE_MS = 10 * 60_000;

interface Row {
  id: number;
  title: string | null;
  year: number | null;
  make: string | null;
  model: string | null;
  sold_price_usd: number | null;
  sold_date: string | null;
  outcome: "sold" | "bid_to" | null;
  mileage: number | null;
  url: string | null;
}

export interface ModelSalesHistory {
  sales: AuctionSale[];
  /** False when the page cap cut the read short, so totals may undercount. */
  complete: boolean;
}

export async function fetchModelSalesHistory(slug: string): Promise<ModelSalesHistory> {
  const since = new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString().slice(0, 10);
  const sales: AuctionSale[] = [];
  let complete = true;
  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE;
    const { data, error } = await supabase
      .from("auctions")
      .select(COLUMNS)
      .eq("model_slug", slug)
      .eq("is_priced", true)
      .not("sold_price_usd", "is", null)
      .gte("sold_date", since)
      .order("sold_date", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    for (const r of rows) {
      if (r.sold_price_usd && r.sold_date && r.outcome) {
        sales.push({
          id: r.id,
          title: r.title,
          year: r.year,
          make: r.make,
          model: r.model,
          soldPrice: r.sold_price_usd,
          soldDate: r.sold_date,
          outcome: r.outcome,
          mileage: r.mileage,
          url: r.url,
        });
      }
    }
    if (rows.length < PAGE_SIZE) break;
    if (page === MAX_PAGES - 1) complete = false;
  }
  return { sales, complete };
}

export const useModelSalesHistory = (slug: string | undefined) =>
  useQuery({
    queryKey: queryKeys.modelSalesHistory(slug),
    queryFn: () => fetchModelSalesHistory(slug as string),
    enabled: Boolean(slug),
    staleTime: STALE_MS,
  });
