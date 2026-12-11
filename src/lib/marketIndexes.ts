/**
 * Make to country of origin.
 *
 * Index construction lives entirely in Postgres, in `collector_index_segments`
 * (supabase/migrations/20261209150000_index_segments.sql), which chains the
 * same month-over-month links as the headline index for every segment. This
 * table exists for `carContext.countryOf` on car and brand pages; `index_make_country` in that migration is its SQL twin,
 * so add a make to both.
 */

/** Country of origin for the makes BaT lists most. Makes not listed fall outside regional indexes. */
export const REGION_BY_MAKE: Readonly<Record<string, string>> = {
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
  Packard: "American", International: "American", "International Harvester": "American", "AM General": "American",
  Auburn: "American", Cord: "American", Duesenberg: "American", Hudson: "American",
  Nash: "American", DeLorean: "American", Hummer: "American", Tesla: "American",
  Willys: "American", Ram: "American", Saleen: "American", "American Bantam": "American",
  Airstream: "American",
};

export const regionOf = (make: string): string | undefined => REGION_BY_MAKE[make];
