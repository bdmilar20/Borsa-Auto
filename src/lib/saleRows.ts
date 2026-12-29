import type { AuctionSale } from "@/lib/marketModel";

export const SALE_COLUMNS = "id, title, year, make, model, sold_price_usd, sold_date, outcome, mileage, url";

export interface SaleRow {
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

export const toSales = (rows: SaleRow[] | null): AuctionSale[] =>
  (rows ?? []).flatMap((r) =>
    r.sold_price_usd && r.sold_date && r.outcome
      ? [
          {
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
          },
        ]
      : [],
  );
