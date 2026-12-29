
import { fetchWithRetry } from "./http.ts";
import { either, isBoolean, isNumber, isString, nullable, validItems, type Shape } from "./shape.ts";

const BASE_URL = "https://bringatrailer.com";
const LISTINGS_FILTER = `${BASE_URL}/wp-json/bringatrailer/1.0/data/listings-filter`;
export const USER_AGENT = "BorsaAutoIngest/0.1 (+https://www.borsaauto.com)";
export const MAX_PER_PAGE = 60;
export const MIN_DIRECTORY_MODELS = 2_000;

export interface BatModel {
  makeSlug: string;
  modelSlug: string;
  name: string;
}

export interface BatListing {
  id: number;
  url: string;
  title: string;
  year: string | number | null;
  current_bid: number;
  currency: string;
  noreserve: boolean;
  timestamp_end: number;
  sold_text: string;
  country_code: string | null;
  thumbnail_url: string | null;
  excerpt: string | null;
}

const LISTING_SHAPE: Shape<BatListing> = {
  id: isNumber,
  url: isString,
  title: isString,
  year: nullable(either(isString, isNumber)),
  current_bid: isNumber,
  currency: isString,
  noreserve: isBoolean,
  timestamp_end: isNumber,
  sold_text: isString,
  country_code: nullable(isString),
  thumbnail_url: nullable(isString),
  excerpt: nullable(isString),
};

export interface ListingsPage {
  itemsTotal: number;
  received: number;
  items: BatListing[];
}

export function parseListingsPage(body: unknown): ListingsPage {
  const { items_total: itemsTotal, items } = (body ?? {}) as { items_total?: unknown; items?: unknown };
  if (!isNumber(itemsTotal) || !Array.isArray(items)) {
    throw new Error("listings-filter: response has no items_total or items array; the feed changed shape.");
  }
  const { valid } = validItems(items, LISTING_SHAPE, "listings-filter");
  return { itemsTotal: itemsTotal as number, received: items.length, items: valid };
}

export interface AuctionRow {
  url: string;
  title: string;
  make: string | null;
  model: string | null;
  year: number | null;
  sold_price: number;
  sold_price_usd: number | null;
  currency: string;
  sold_date: string;
  outcome: "sold" | "bid_to";
  has_reserve: boolean;
  reserve_met: boolean;
  mileage: number | null;
  location: string | null;
  photo_url: string | null;
  source: "bringatrailer";
  bat_listing_id: number;
  bat_model_slug: string | null;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  prime: "′",
  Prime: "″",
  times: "×",
  deg: "°",
  eacute: "é",
  aacute: "á",
  uuml: "ü",
  ouml: "ö",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] !== "#") return NAMED_ENTITIES[body] ?? whole;
    const cp = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    if (!Number.isInteger(cp) || cp <= 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return whole;
    return cp === 0xa0 ? " " : String.fromCodePoint(cp);
  });
}

export function parseModelDirectory(html: string): BatModel[] {
  const card =
    /class="previous-listing-image-link" href="https:\/\/bringatrailer\.com\/([a-z0-9-]+)\/([a-z0-9-]+)\/">[\s\S]*?alt="([^"]*)"/g;
  const models = new Map<string, BatModel>();
  for (const [, makeSlug, modelSlug, alt] of html.matchAll(card)) {
    models.set(`${makeSlug}/${modelSlug}`, { makeSlug, modelSlug, name: decodeEntities(alt).trim() });
  }
  return [...models.values()];
}

export function parseKeywordPages(html: string): number[] {
  return keywordPages(html) ?? [];
}

function jsonObjectAt(text: string, start: number): unknown {
  let depth = 0;
  const keys: string[] = [];
  for (const token of text.slice(start).matchAll(/("(?:[^"\\]|\\.)*")(\s*:)?|[{}]/g)) {
    if (depth === 1 && token[1] && token[2]) keys.push(token[1]);
    if (token[0] === "{") depth += 1;
    if (token[0] === "}") depth -= 1;
    if (depth > 0) continue;
    try {
      const names = keys.map((key) => JSON.parse(key));
      if (new Set(names).size !== names.length) return undefined;
      return JSON.parse(text.slice(start, start + token.index + 1));
    } catch {
      return undefined;
    }
  }
  return undefined;
}

const isPageId = (id: unknown) => Number.isSafeInteger(id) && Number(id) > 0;

function keywordPages(html: string): number[] | undefined {
  for (const key of html.matchAll(/"base_filter"\s*:\s*(?=\{)/g)) {
    const filter = jsonObjectAt(html, key.index + key[0].length);
    if (typeof filter !== "object" || filter === null || !("keyword_pages" in filter)) continue;
    const { keyword_pages: ids } = filter;
    const isModel = !("items_type" in filter) || filter.items_type === "model";
    if (isModel && Array.isArray(ids) && ids.every(isPageId)) return ids;
  }
  return undefined;
}

export const slugifyMake = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function splitMakeModel(name: string, makeSlug: string): { make: string; model: string } {
  const words = name.split(/\s+/);
  for (let n = 1; n <= words.length; n++) {
    if (slugifyMake(words.slice(0, n).join(" ")) === makeSlug) {
      return { make: words.slice(0, n).join(" "), model: words.slice(n).join(" ") || name };
    }
  }
  return { make: makeSlug, model: name };
}

export function parseMileage(text: string): number | null {
  const m = text.match(/\b(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?k?)[\s-]+miles?\b/i);
  if (!m) return null;
  const raw = m[1].toLowerCase().replace(/,/g, "");
  const value = raw.endsWith("k") ? parseFloat(raw) * 1000 : Number(raw);
  return Number.isFinite(value) && value < 2_000_000 ? Math.round(value) : null;
}

export function toAuctionRow(item: BatListing, model: BatModel | null): AuctionRow | null {
  const outcome = item.sold_text.startsWith("Sold for")
    ? "sold"
    : item.sold_text.startsWith("Bid to")
      ? "bid_to"
      : null;
  if (!outcome || !item.current_bid || !item.timestamp_end) return null;
  if (!item.url?.startsWith("https://")) return null;

  const { make, model: modelName } = model
    ? splitMakeModel(model.name, model.makeSlug)
    : { make: null, model: null };
  const year = Number(item.year);
  return {
    url: item.url,
    title: decodeEntities(item.title),
    make,
    model: modelName,
    year: Number.isInteger(year) && year > 1885 ? year : null,
    sold_price: item.current_bid,
    sold_price_usd: item.currency === "USD" ? item.current_bid : null,
    currency: item.currency,
    sold_date: new Date(item.timestamp_end * 1000).toISOString().slice(0, 10),
    outcome,
    has_reserve: !item.noreserve,
    reserve_met: outcome === "sold",
    mileage: parseMileage(item.title) ?? parseMileage(item.excerpt ?? ""),
    location: item.country_code,
    photo_url: item.thumbnail_url?.split("?")[0] ?? null,
    source: "bringatrailer",
    bat_listing_id: item.id,
    bat_model_slug: model ? `${model.makeSlug}/${model.modelSlug}` : null,
  };
}

async function request(url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetchWithRetry(url, { ...init, headers: { "User-Agent": USER_AGENT, ...init.headers } });
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${url} failed: HTTP ${res.status}`);
  return res;
}

async function requestPage(url: string): Promise<string> {
  const html = await (await request(url)).text();
  if (!/<\/html>/i.test(html)) throw new Error(`${url} came back cut short.`);
  return html;
}

export async function fetchModelDirectory(): Promise<BatModel[]> {
  const models = parseModelDirectory(await requestPage(`${BASE_URL}/models/`));
  if (models.length < MIN_DIRECTORY_MODELS) {
    throw new Error(
      `The model directory came back with ${models.length || "no"} models, under the ${MIN_DIRECTORY_MODELS} expected; its page may have changed.`,
    );
  }
  return models;
}

export function parseListingModel(html: string, models: Map<string, BatModel>): BatModel | null {
  for (const [, path] of html.matchAll(/href="https:\/\/bringatrailer\.com\/([a-z0-9-]+\/[a-z0-9-]+)\/"/g)) {
    const model = models.get(path);
    if (model) return model;
  }
  return null;
}

export async function fetchListingModel(url: string, models: Map<string, BatModel>): Promise<BatModel | null> {
  const html = await requestPage(url);
  if (!/<div\b[^>]*\sdata-listing-intro-id=(["'])\d+\1/.test(html)) throw new Error(`${url} came back without a listing.`);
  return parseListingModel(html, models);
}

export async function fetchKeywordPages(model: BatModel): Promise<number[]> {
  const url = `${BASE_URL}/${model.makeSlug}/${model.modelSlug}/`;
  const ids = keywordPages(await requestPage(url));
  if (!ids) throw new Error(`${url} came back without a model filter.`);
  return ids;
}

export async function fetchListingsPage(keywordPages: number[], page: number): Promise<ListingsPage> {
  const res = await request(LISTINGS_FILTER, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      page,
      per_page: MAX_PER_PAGE,
      get_items: 1,
      get_stats: 0,
      sort: "td",
      base_filter: { keyword_pages: keywordPages, items_type: "listing" },
      filter: { keyword_pages: [] },
    }),
  });
  return parseListingsPage(await res.json());
}

export { sleep } from "./timers.ts";
