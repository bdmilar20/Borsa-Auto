import { cn } from "@/lib/utils";

/**
 * A monogram tile for a make. Deliberately not a logo: no external images, no
 * network, no trademark exposure. Curated abbreviations for the makes BaT lists
 * most, initials for everything else.
 */

const ABBREVIATIONS: Record<string, string> = {
  Porsche: "Po", BMW: "BMW", "Mercedes-Benz": "MB", Ferrari: "Fe", Lamborghini: "Lo",
  "Aston Martin": "AM", Audi: "Au", "Alfa Romeo": "AR", Maserati: "Ma", McLaren: "Mc",
  Jaguar: "Ja", "Land Rover": "LR", Lotus: "Lt", Bentley: "Be", "Rolls-Royce": "RR",
  MG: "MG", Triumph: "Tr", "Austin-Healey": "AH", Austin: "Au", Mini: "Mi", Morgan: "Mg",
  Volkswagen: "VW", Volvo: "Vo", Saab: "Sa", Fiat: "Fi", Lancia: "La", Abarth: "Ab",
  "De Tomaso": "DT", Toyota: "To", Lexus: "Lx", Honda: "Ho", Acura: "Ac", Nissan: "Ni",
  Datsun: "Da", Mazda: "Mz", Subaru: "Su", Mitsubishi: "Mi", Suzuki: "Sz", Isuzu: "Is",
  Infiniti: "In", Chevrolet: "Cv", Ford: "Fo", Dodge: "Do", Plymouth: "Pl", Pontiac: "Pt",
  Buick: "Bu", Cadillac: "Ca", Oldsmobile: "Ol", Chrysler: "Cr", Lincoln: "Ln", Mercury: "Me",
  AMC: "AMC", Jeep: "Je", GMC: "GMC", Ram: "Ra", Shelby: "Sh", Studebaker: "St",
  Packard: "Pa", International: "IH", "AM General": "AMG", DeLorean: "DL", Tesla: "Te",
  Hummer: "Hu", Willys: "Wi", Peugeot: "Pe", Renault: "Re", Citroen: "Ci", Alpine: "Al",
  Bugatti: "Bu", Opel: "Op", Alpina: "Ap", Iso: "Is", Jensen: "Je", TVR: "TVR", AC: "AC",
};

/** Curated abbreviation, else initials of the first two words, else the first two letters. */
export function makeAbbreviation(make: string): string {
  const known = ABBREVIATIONS[make];
  if (known) return known;
  const words = make.split(/[\s-]+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  const w = words[0] ?? "";
  return w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w[1].toLowerCase();
}

const SIZES = {
  sm: "h-6 w-6 text-[9px]",
  md: "h-8 w-8 text-[11px]",
  lg: "h-12 w-12 text-sm",
} as const;

interface MakeMarkProps {
  make: string;
  size?: keyof typeof SIZES;
  className?: string;
}

const MakeMark = ({ make, size = "md", className }: MakeMarkProps) => {
  const text = makeAbbreviation(make);
  return (
    <span
      role="img"
      aria-label={make}
      title={make}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-md border border-border bg-secondary",
        "font-mono font-semibold tabular-nums tracking-tight text-foreground",
        SIZES[size],
        text.length > 2 && "tracking-tighter",
        className,
      )}
    >
      <span aria-hidden="true">{text}</span>
    </span>
  );
};

export default MakeMark;
