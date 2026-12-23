import { listChange, type Preferences, type PreferencesEdit } from "@/lib/preferences";
import { decodeOwned, encodeOwned, type OwnedRef } from "@/lib/garageMath";


export interface Answers {
  uses: string[];
  makes: string[];
  eras: string[];
  owns: Preferences["ownsCollectorCar"];
  owned: OwnedRef[];
  budget: string | null;
}

export const EMPTY_ANSWERS: Answers = { uses: [], makes: [], eras: [], owns: null, owned: [], budget: null };

export const MAX_OWNED = 5;

export const QUESTION_TITLES = {
  uses: "What do you use Borsa for?",
  interests: "Which makes and eras do you follow?",
  owns: "Do you own a collector car?",
  budget: "Typical budget per car?",
} as const;

export const QUESTION_HINTS = {
  uses: "Pick any that apply.",
  interests: "We use this to put the right cars first. Pick as many as you like.",
  owns: "Owned cars go in your Garage, where we track their market value.",
  budget: "Used only to choose which cars to show first.",
} as const;


export const USES = [
  { key: "buying", label: "Buying" },
  { key: "selling", label: "Selling" },
  { key: "tracking-owned", label: "Tracking what I own" },
  { key: "following-market", label: "Following the market" },
  { key: "curious", label: "Just curious" },
] as const;

export const ERAS = [
  { label: "Pre-war", decades: ["1900s", "1910s", "1920s", "1930s"] },
  { label: "1940s", decades: ["1940s"] },
  { label: "1950s", decades: ["1950s"] },
  { label: "1960s", decades: ["1960s"] },
  { label: "1970s", decades: ["1970s"] },
  { label: "1980s", decades: ["1980s"] },
  { label: "1990s", decades: ["1990s"] },
  { label: "2000s", decades: ["2000s"] },
  { label: "2010s+", decades: ["2010s", "2020s"] },
] as const;

export const eraSelected = (eras: string[], decades: readonly string[]) => decades.every((d) => eras.includes(d));

export const toggleEra = (eras: string[], decades: readonly string[]): string[] =>
  eraSelected(eras, decades) ? eras.filter((d) => !decades.includes(d)) : [...new Set([...eras, ...decades])];

export const PREFER_NOT = "prefer-not";

export interface BudgetBand {
  key: string;
  label: string;
  min: number;
  max: number;
}

export const BUDGETS: BudgetBand[] = [
  { key: "under-25k", label: "Under $25k", min: 0, max: 25_000 },
  { key: "25-75k", label: "$25–75k", min: 25_000, max: 75_000 },
  { key: "75-200k", label: "$75–200k", min: 75_000, max: 200_000 },
  { key: "200k-1m", label: "$200k–1M", min: 200_000, max: 1_000_000 },
  { key: "1m-plus", label: "$1M+", min: 1_000_000, max: Number.POSITIVE_INFINITY },
];

export const bandOf = (budget: string | null): BudgetBand | undefined => BUDGETS.find((b) => b.key === budget);

export const answersFromPreferences = (p: Preferences): Answers => ({
  uses: p.uses,
  makes: p.interestsMakes,
  eras: p.interestsEras,
  owns: p.ownsCollectorCar,
  owned: p.ownedCars.map(decodeOwned),
  budget: p.budget,
});

export const answersToPatch = (a: Partial<Answers>): Partial<Preferences> => ({
  ...(a.uses !== undefined && { uses: a.uses }),
  ...(a.makes !== undefined && { interestsMakes: a.makes }),
  ...(a.eras !== undefined && { interestsEras: a.eras }),
  ...(a.owns !== undefined && { ownsCollectorCar: a.owns }),
  ...(a.owned !== undefined && { ownedCars: a.owned.map(encodeOwned) }),
  ...(a.budget !== undefined && { budget: a.budget }),
});

export function answersToEdit(shown: Answers, patch: Partial<Answers>): PreferencesEdit {
  const uses = listChange(shown.uses, patch.uses ?? shown.uses);
  const makes = listChange(shown.makes, patch.makes ?? shown.makes);
  const eras = listChange(shown.eras, patch.eras ?? shown.eras);
  return (current) => ({
    ...answersToPatch(patch),
    ...(patch.uses && { uses: uses(current.uses) }),
    ...(patch.makes && { interestsMakes: makes(current.interestsMakes) }),
    ...(patch.eras && { interestsEras: eras(current.interestsEras) }),
  });
}

export const toggleIn = (list: string[], value: string): string[] =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
