import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { queryKeys } from "@/lib/queryKeys";
import type { AuctionSale } from "@/lib/marketModel";
import { SALE_COLUMNS, toSales, type SaleRow } from "@/lib/saleRows";


const PAGE_SIZE = 1000;
const MAX_PAGES = 5;
const HISTORY_DAYS = 365 * 5 + 31;
const STALE_MS = 10 * 60_000;

export interface ModelSalesHistory {
  sales: AuctionSale[];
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
      .select(SALE_COLUMNS)
      .eq("model_slug", slug)
      .eq("is_priced", true)
      .not("sold_price_usd", "is", null)
      .gte("sold_date", since)
      .order("sold_date", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const rows = (data ?? []) as SaleRow[];
    sales.push(...toSales(rows));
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
