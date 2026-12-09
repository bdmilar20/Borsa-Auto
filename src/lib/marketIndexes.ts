/**
 * Make to country of origin.
 *
 * This file used to build the regional indexes in the browser, by rebasing each
 * model to 100 at the start of a fixed five-year window and taking a
 * sales-weighted mean. That method needed a full 60-month history from every
 * member, so it covered a fraction of the market, and it could not survive a
 * model entering or leaving the data mid-window.
 *
 * Index construction now lives entirely in Postgres, in
 * `collector_index_segments` (supabase/migrations/20261209150000_index_segments.sql),
 * which chains the same month-over-month links as the headline index for every
 * segment. The table below remains because `carContext.countryOf` uses it for
 * car and brand pages; `index_make_country` in that migration is its SQL twin,
 * so add a make to both.
 */

/** Country of origin for the makes BaT lists most. Makes not listed fall outside regional indexes. */
const REGION_BY_MAKE: Record<string, string> = {
  // German
  Audi: "German", BMW: "German", "Mercedes-Benz": "German", Porsche: "German",
  Volkswagen: "German", Opel: "German", NSU: "German", Borgward: "German", Alpina: "German",
  // Italian
  "Alfa Romeo": "Italian", Ferrari: "Italian", Fiat: "Italian", Lamborghini: "Italian",
  Lancia: "Italian", Maserati: "Italian", Abarth: "Italian", "De Tomaso": "Italian",
  Iso: "Italian", Bizzarrini: "Italian", Pagani: "Italian",
  // British
  "Aston Martin": "British", Jaguar: "British", "Land Rover": "British", Lotus: "British",
  McLaren: "British", MG: "British", Triumph: "British", Austin: "British",
  "Austin-Healey": "British", Bentley: "British", "Rolls-Royce": "British", Mini: "British",
  Morgan: "British", TVR: "British", Sunbeam: "British", AC: "British", Jensen: "British",
  Allard: "British", Ariel: "British", Caterham: "British", Noble: "British",
  // Japanese
  Acura: "Japanese", Datsun: "Japanese", Honda: "Japanese", Lexus: "Japanese",
  Mazda: "Japanese", Mitsubishi: "Japanese", Nissan: "Japanese", Subaru: "Japanese",
  Toyota: "Japanese", Infiniti: "Japanese", Suzuki: "Japanese", Isuzu: "Japanese",
  // American
  AMC: "American", Buick: "American", Cadillac: "American", Chevrolet: "American",
  Chrysler: "American", Dodge: "American", Ford: "American", GMC: "American",
  Jeep: "American", Lincoln: "American", Mercury: "American", Oldsmobile: "American",
  Plymouth: "American", Pontiac: "American", Shelby: "American", Studebaker: "American",
  Packard: "American", International: "American", "AM General": "American",
  Auburn: "American", Cord: "American", Duesenberg: "American", Hudson: "American",
  Nash: "American", DeLorean: "American", Hummer: "American", Tesla: "American",
  Willys: "American", Ram: "American", Saleen: "American", "American Bantam": "American",
  Airstream: "American",
};

export const regionOf = (make: string): string | undefined => REGION_BY_MAKE[make];
