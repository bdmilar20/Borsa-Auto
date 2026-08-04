// Decorative marque strip. Deliberately carries no prices or figures — nothing
// here is a claim about data we hold. If you later want this to show real
// recent sale results, it should read them from Supabase rather than gain a
// hardcoded number.
const MARQUES = [
  "Porsche 911",
  "Ferrari 308",
  "Lancia Delta Integrale",
  "BMW M3 E30",
  "Mercedes-Benz 190E",
  "Alfa Romeo Giulia",
  "Land Rover Defender",
  "Toyota Land Cruiser",
  "Datsun 240Z",
  "Jaguar E-Type",
  "Ford Bronco",
  "Aston Martin DB5",
  "Lamborghini Countach",
  "Audi Quattro",
  "Volkswagen Bus",
];

const MarqueTicker = () => (
  <div className="relative overflow-hidden border-y border-border bg-surface/40 py-3.5">
    <div
      className="flex w-max animate-ticker gap-10"
      aria-hidden="true"
      style={{ willChange: "transform" }}
    >
      {[0, 1].map((copy) => (
        <div key={copy} className="flex shrink-0 items-center gap-10">
          {MARQUES.map((marque) => (
            <span
              key={marque}
              className="flex items-center gap-3 whitespace-nowrap font-mono-num text-[11px] uppercase tracking-[0.12em] text-muted-foreground"
            >
              <span className="h-1 w-1 rounded-full bg-foreground/25" />
              {marque}
            </span>
          ))}
        </div>
      ))}
    </div>

    {/* Feather the edges so items enter and leave rather than clipping. */}
    <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-background to-transparent" />
    <div className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-background to-transparent" />
  </div>
);

export default MarqueTicker;
