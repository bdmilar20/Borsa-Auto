import type { MarketModel } from "@/lib/marketModel";
import { regionOf } from "@/lib/marketIndexes";

/**
 * Context for a car row: era, segment, country of origin. Everything here is a
 * curated lookup over make, model name and model years, not data from the
 * database, so it is cheap, deterministic and easy to correct. When a row is
 * miscategorised, fix the keyword tables below.
 */

type CarLike = Pick<MarketModel, "make" | "model" | "yearStart" | "yearEnd">;

// ---------------------------------------------------------------------------
// Era
// ---------------------------------------------------------------------------

export interface Era {
  /** `1986–1991`, a single year when the run is one year, empty when years are unknown. */
  label: string;
  /** Decade of the midpoint of the production run: `1980s`. `Unknown` without years. */
  decade: string;
}

const decadeOfYear = (year: number) => `${Math.floor(year / 10) * 10}s`;

export function eraOf(model: Pick<MarketModel, "yearStart" | "yearEnd">): Era {
  const start = model.yearStart || model.yearEnd;
  const end = model.yearEnd || model.yearStart;
  if (!start) return { label: "", decade: "Unknown" };
  const label = start === end ? String(start) : `${start}–${end}`;
  return { label, decade: decadeOfYear(Math.round((start + end) / 2)) };
}

/** Every decade the production run touches, for matching a user's era interests. */
export function decadesSpanned(model: Pick<MarketModel, "yearStart" | "yearEnd">): string[] {
  const start = model.yearStart || model.yearEnd;
  const end = model.yearEnd || model.yearStart;
  if (!start) return [];
  const out: string[] = [];
  for (let d = Math.floor(start / 10) * 10; d <= end; d += 10) out.push(`${d}s`);
  return out;
}

// ---------------------------------------------------------------------------
// Segment
// ---------------------------------------------------------------------------

export const SEGMENTS = [
  "Sports",
  "GT",
  "Exotic",
  "SUV & 4x4",
  "Truck",
  "Classic",
  "Muscle",
  "Modern performance",
  "Other",
] as const;
export type Segment = (typeof SEGMENTS)[number];

// One compiled alternation per word list. Building a RegExp per pattern per
// call cost ~0.5 s of main thread on a throttled phone, since every model in
// the market list is classified on load (Lighthouse, 2026-12-10).
const compiled = new WeakMap<readonly string[], RegExp>();

/** Whole-word, case-insensitive match of any pattern (regex source) against `haystack`. */
const hasAny = (haystack: string, patterns: readonly string[]) => {
  let re = compiled.get(patterns);
  if (!re) {
    re = new RegExp(`(^|[^a-z0-9])(${patterns.map((p) => `(?:${p})`).join("|")})([^a-z0-9]|$)`, "i");
    compiled.set(patterns, re);
  }
  return patterns.length > 0 && re.test(haystack);
};

const SUV_WORDS = [
  "land rover", "range rover", "defender", "discovery", "jeep", "wrangler", "cherokee",
  "wagoneer", "bronco", "blazer", "land cruiser", "fj\\d*", "4runner", "hummer", "g-class",
  "g-wagen", "scout", "suburban", "tahoe", "yukon", "cayenne", "macan", "urus", "samurai",
  "jimny", "pajero", "montero", "trooper", "cj-?\\d*", "sequoia", "patrol", "gl\\d+", "4x4",
];
const TRUCK_WORDS = [
  "truck", "pickup", "f-?[1-9]\\d\\d", "c-?[123]0", "k-?[123]0", "ranger", "tacoma", "hilux",
  "power wagon", "sierra", "silverado", "el camino", "ram", "dually", "ranchero", "t-?100",
  "f-series", "c/k", "d-series", "tundra",
];
const EXOTIC_MAKES = ["Ferrari", "Lamborghini", "McLaren", "Pagani", "Bugatti", "Koenigsegg", "Maybach"];
const EXOTIC_WORDS = [
  "carrera gt", "959", "918", "gt40", "enzo", "f40", "f50", "laferrari", "xj220", "sls",
  "slr", "countach", "diablo", "miura", "huracan", "aventador", "murcielago", "gallardo",
  "senna", "speedtail", "pantera", "esprit", "ford gt",
];
const MUSCLE_WORDS = [
  "mustang", "camaro", "charger", "challenger", "gto", "chevelle", "road runner", "roadrunner",
  "barracuda", "cuda", "firebird", "trans am", "nova", "judge", "gtx", "super bee", "javelin",
  "torino", "cyclone", "442", "skylark", "fairlane", "coronet", "monte carlo", "dart",
  "duster", "demon", "hellcat",
];
const GT_MAKES = ["Aston Martin", "Maserati", "Bentley", "Jensen", "Iso", "Bizzarrini", "Facel Vega", "Bristol"];
const GT_WORDS = [
  "gt", "gtb", "gts", "gtc", "gran turismo", "continental", "db\\d+", "xk\\d*", "xkr?",
  "928", "sl-?class", "2000gt", "lexus lc\\d*", "dbs", "vantage", "quattroporte", "ghibli",
  "bora", "merak", "gt-?r",
];
const SPORTS_MAKES = ["Lotus", "Caterham", "Ariel", "Morgan", "TVR", "Alpine", "Austin-Healey", "MG", "Triumph", "Porsche", "Abarth"];
const SPORTS_WORDS = [
  "911", "912", "914", "356", "944", "968", "boxster", "cayman", "miata", "mx-?5", "rx-?[78]",
  "nsx", "corvette", "z-?3", "z-?4", "m3", "m2", "m4", "mgb", "mga", "spitfire", "tr-?[2-8]",
  "elan", "elise", "evora", "cobra", "s2000", "supra", "240z", "260z", "280z", "300zx", "350z",
  "370z", "mr2", "spider", "duetto", "giulia", "gtv", "e-?type", "xke", "roadster",
  "speedster", "barchetta", "sunbeam tiger", "healey", "fairlady", "gt3", "gt4", "gt2",
  "carrera", "targa", "midget", "x1/9", "viper", "z06", "zr1",
];
const MODERN_PERF_WORDS = [
  "amg", "gt-?r", "gt3", "gt4", "gt2", "type r", "wrx", "sti", "evo", "viper", "z06", "zr1",
  "gt500", "hellcat", "m3", "m4", "m5", "rs\\d*", "r8", "cts-?v", "gt350", "trackhawk",
  "nismo", "lfa",
];

const isAmerican = (make: string) => regionOf(make) === "American";

/** Mercedes SLs are named like "300SL", which no whole-word pattern would catch. */
const isMercedesSL = (m: CarLike) => /mercedes/i.test(m.make) && /(^|[^a-z0-9])\d*sl([^a-z0-9]|$)/i.test(m.model);

export function segmentOf(model: CarLike): Segment {
  const name = `${model.make} ${model.model}`;
  const start = model.yearStart || model.yearEnd || 0;
  const end = model.yearEnd || model.yearStart || 0;
  const modern = start >= 2000;

  // Off-road and trucks first: a Land Rover or International is never "Classic" or "Sports".
  if (hasAny(name, SUV_WORDS)) return "SUV & 4x4";
  if (hasAny(name, TRUCK_WORDS) || model.make === "International") return "Truck";

  if (EXOTIC_MAKES.includes(model.make) || hasAny(name, EXOTIC_WORDS)) return "Exotic";

  if (isAmerican(model.make) && hasAny(model.model, MUSCLE_WORDS)) {
    return modern ? "Modern performance" : "Muscle";
  }

  if (modern && hasAny(name, MODERN_PERF_WORDS)) return "Modern performance";

  if (GT_MAKES.includes(model.make) || hasAny(name, GT_WORDS) || isMercedesSL(model)) {
    return modern ? "Modern performance" : "GT";
  }
  if (SPORTS_MAKES.includes(model.make) || hasAny(name, SPORTS_WORDS)) {
    return modern ? "Modern performance" : "Sports";
  }

  // What is left and built before 1975 is simply a classic.
  if (end && end < 1975) return "Classic";
  return "Other";
}

// ---------------------------------------------------------------------------
// Collector-car filter
// ---------------------------------------------------------------------------

/*
 * The data has no vehicle-type field, and the source (Bring a Trailer) sells
 * motorcycles, scooters, boats, trailers and ordinary modern work trucks next to
 * the cars. Left alone, "Honda CR & CRF" (a dirt bike) tops the movers and Harley-
 * Davidson is the second chip in onboarding. This is the curated answer: a
 * deny-list of non-car makes, per-make rules where a maker built both cars and
 * bikes (Honda, Suzuki, Triumph, BMW), and a cut-off for mass-market modern
 * pickups and vans. When a row is miscategorised, edit these tables.
 *
 * It only decides what *defaults* show. Direct URLs and search still reach
 * everything (see `relevance.ts`).
 */

/** Makes that sell no cars at all (lower case). */
export const NON_CAR_MAKES = new Set([
  "harley-davidson", "ducati", "indian", "indian-motorcycles", "kawasaki", "yamaha",
  "aprilia", "bsa", "bimota", "bultaco", "buell", "confederate", "hodaka", "husqvarna",
  "ktm", "laverda", "matchless", "montesa", "moto guzzi", "mv agusta", "norton", "polaris",
  "puch", "ural", "velocette", "vespa", "vincent", "cushman", "fuji", "quadro",
  "airstream", "chris-craft", "donzi", "john deere", "freightliner",
].map((m) => m.toLowerCase()));

/** Honda and Suzuki: only the car and kei-vehicle lines count; every other model is a bike or ATV. */
export const CAR_MODELS_BY_MAKE: Record<string, string[]> = {
  honda: [
    "accord", "acty", "s2000", "ap1", "ap2", "beat", "city", "civic", "cr-v", "crx", "element",
    "fit", "insight", "n360", "odyssey", "pickup", "pilot", "prelude", "s600", "z600",
    "nsx", "ridgeline", "passport", "integra",
  ],
  suzuki: ["alto", "cappuccino", "carry", "every", "jimny", "samurai", "x-90", "swift", "sidekick", "vitara", "escudo"],
};

/** Triumph built the TR/Spitfire/GT6 cars and the Bonneville/Tiger bikes under one name. */
export const TRIUMPH_BIKE_WORDS = [
  "bonneville", "daytona", "3ta", "5t", "5ta", "motorcycle", "race bikes", "rocket", "scrambler",
  "speed twin", "speed triple", "sprint", "thunderbird", "tiger", "trident", "trophy",
  "thruxton", "trail blazer", "x-75",
];

/** BMW R, K, F, G and S series are bikes ("R100", "R nineT", "K1200 & K1300", "R1250GS"); no BMW car starts so. */
export const BMW_BIKE = /^(r\s?(\d|nine|18)|k\s?\d|[fgs]\s?\d{3,4}(\s?(gs|rr|r|xr))?\b)/i;

/** Farm and heavy-truck models from makes that otherwise sell collector cars. */
export const NON_CAR_MODELS = /(^|[^a-z0-9])(farmall|loadstar|topkick)([^a-z0-9]|$)/i;

/** Vans and fleet vehicles that are not the collectible kind (a Vanagon or Westfalia is). */
export const FLEET_VAN_WORDS = [
  "sprinter", "transit", "express", "econoline van", "caravan & grand caravan", "ram van",
  "odyssey minivan", "g-series van", "van",
];

/** Pickups of this name stay: performance and special-edition trucks collectors do chase. */
const COLLECTIBLE_TRUCK_WORDS = [
  "raptor", "lightning", "svt", "srt-?10", "trx", "shelby", "roush", "saleen", "hellcat",
  "power wagon", "ssr", "syclone", "typhoon",
];

/**
 * Pickups whose production run midpoint is this year or later are ordinary work
 * trucks. Toyota's cut-off is later: the 1990s Tacoma and Hilux are cult classics.
 */
const MODERN_TRUCK_FROM = 1990;
const MODERN_TRUCK_FROM_BY_MAKE: Record<string, number> = { toyota: 2003 };

export function isCollectorCar(model: CarLike): boolean {
  const make = model.make.toLowerCase();
  const name = model.model;

  if (NON_CAR_MAKES.has(make)) return false;
  if (NON_CAR_MODELS.test(name)) return false;

  const carLines = CAR_MODELS_BY_MAKE[make];
  if (carLines) return hasAny(name, carLines);
  if (make === "triumph" && hasAny(name, TRIUMPH_BIKE_WORDS)) return false;
  if (make === "bmw" && BMW_BIKE.test(name.trim())) return false;

  if (hasAny(name, COLLECTIBLE_TRUCK_WORDS)) return true;
  if (hasAny(name, FLEET_VAN_WORDS)) return false;

  const start = model.yearStart || model.yearEnd || 0;
  const end = model.yearEnd || model.yearStart || 0;
  const midpoint = start && end ? (start + end) / 2 : 0;
  if (midpoint >= (MODERN_TRUCK_FROM_BY_MAKE[make] ?? MODERN_TRUCK_FROM) && segmentOf(model) === "Truck") return false;
  return true;
}

// ---------------------------------------------------------------------------
// Country
// ---------------------------------------------------------------------------

/** Makes the regional-index table in `marketIndexes.ts` does not cover. */
const EXTRA_COUNTRY: Record<string, string> = {
  Volvo: "Swedish", Saab: "Swedish", Koenigsegg: "Swedish",
  Peugeot: "French", Renault: "French", Citroen: "French", "Citroën": "French",
  Alpine: "French", Bugatti: "French", Delahaye: "French", "Facel Vega": "French",
  Matra: "French", Talbot: "French",
  Bristol: "British", Lagonda: "British", Daimler: "British", Healey: "British",
  Hillman: "British", Riley: "British", Rover: "British", Reliant: "British",
  Vauxhall: "British",
  Maybach: "German", Smart: "German", Trabant: "German",
  Hyundai: "Korean", Kia: "Korean", Genesis: "Korean",
  "Škoda": "Czech", Skoda: "Czech", Tatra: "Czech",
  Lada: "Russian", Yugo: "Serbian",
  Spyker: "Dutch", DAF: "Dutch", SEAT: "Spanish", Hispano: "Spanish",
  Innocenti: "Italian", Autobianchi: "Italian",
  Rivian: "American", Lucid: "American", Fisker: "American", Panoz: "American",
  Vector: "American", Mosler: "American", Avanti: "American", Checker: "American",
  Kaiser: "American", Crosley: "American", Tucker: "American", Edsel: "American",
  DeSoto: "American", Rambler: "American",
};

export function countryOf(make: string): string | undefined {
  return regionOf(make) ?? EXTRA_COUNTRY[make];
}

// ---------------------------------------------------------------------------
// One-line description
// ---------------------------------------------------------------------------

/** `1986–1991 · Sports · German`. Parts that are unknown are left out. */
export function describe(model: CarLike): string {
  const { label } = eraOf(model);
  const segment = segmentOf(model);
  const country = countryOf(model.make);
  return [label, segment === "Other" ? "" : segment, country ?? ""].filter(Boolean).join(" · ");
}
