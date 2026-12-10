import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SectionLabel from "@/components/shared/SectionLabel";
import { useModelDrivers, usePriceModelTerms } from "@/lib/auctionsQueries";
import { formatUsd, formatCount } from "@/lib/marketMetrics";
import {
  FLAG_TERMS,
  TERM_LABELS,
  estimatePrice,
  formatEffect,
  hasOwnMileage,
  isSignificant,
  pctEffect,
  perDoubling,
  varies,
  type FlagTerm,
} from "@/lib/priceModel";
import { cn } from "@/lib/utils";

type Choice = "typical" | "yes" | "no";
const CHOICES: { key: Choice; label: string }[] = [
  { key: "typical", label: "Typical" },
  { key: "yes", label: "Yes" },
  { key: "no", label: "No" },
];

/** The same quiet chips as the chart's range selector. */
const ChoiceChips = ({
  value,
  onChange,
  label,
}: {
  value: Choice;
  onChange: (next: Choice) => void;
  label: string;
}) => (
  <div role="group" aria-label={label} className="flex items-center gap-0.5">
    {CHOICES.map((c) => (
      <button
        key={c.key}
        type="button"
        aria-pressed={value === c.key}
        onClick={() => onChange(c.key)}
        className={cn(
          "rounded-md px-2 py-0.5 text-[11px] transition-colors duration-150 max-md:min-h-10",
          "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
          value === c.key ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
        )}
      >
        {c.label}
      </button>
    ))}
  </div>
);

const Row = ({
  label,
  effect,
  weak,
  children,
}: {
  label: string;
  effect: string;
  weak?: boolean;
  children: React.ReactNode;
}) => (
  <li className="space-y-1.5">
    <div className="flex items-baseline justify-between gap-3 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={cn("shrink-0 whitespace-nowrap font-mono tabular-nums", weak ? "text-muted-foreground/60" : "text-foreground")}
        title={weak ? "Not distinguishable from no effect in the data" : undefined}
      >
        {effect}
      </span>
    </div>
    {children}
  </li>
);

/**
 * What moves this model's price, and an estimate for one specific car.
 *
 * Every control starts at "Typical", which is the mix of cars behind the model
 * median, so the estimate opens at the median and only moves when the reader
 * says something about their car. Weights come from the hedonic model in
 * `src/lib/priceModel.ts`; this component applies them and fits nothing.
 */
const PriceModelPanel = ({
  slug,
  median,
  yearMin,
  yearMax,
}: {
  slug: string;
  median: number;
  yearMin: number;
  yearMax: number;
}) => {
  const terms = usePriceModelTerms();
  const drivers = useModelDrivers(slug);

  const [miles, setMiles] = useState("");
  const [year, setYear] = useState("");
  const [flags, setFlags] = useState<Partial<Record<FlagTerm, Choice>>>({});

  const d = drivers.data;
  const t = terms.data;

  const milesValue = miles.trim() === "" ? null : Number(miles.replace(/[^\d]/g, ""));
  const yearValue = year === "" ? null : Number(year);

  const estimate = useMemo(() => {
    if (!d || !t) return null;
    const chosen: Partial<Record<FlagTerm, boolean>> = {};
    for (const f of FLAG_TERMS) {
      const c = flags[f];
      if (c === "yes") chosen[f] = true;
      else if (c === "no") chosen[f] = false;
    }
    return estimatePrice(median, t, d, {
      miles: Number.isFinite(milesValue) ? milesValue : null,
      year: yearValue,
      flags: chosen,
    });
  }, [d, t, flags, median, milesValue, yearValue]);

  const shell = (body: React.ReactNode) => (
    <div className="rounded-xl border border-border bg-card p-5" data-testid="price-model">
      <SectionLabel className="mb-3">PRICE MODEL</SectionLabel>
      {body}
    </div>
  );

  if (terms.isLoading || drivers.isLoading) {
    return shell(<p className="text-xs text-muted-foreground">Loading the price model…</p>);
  }
  if (terms.isError || drivers.isError || !t || !d || estimate == null) {
    return shell(<p className="text-xs text-muted-foreground">The price model is unavailable right now.</p>);
  }

  const delta = estimate / median - 1;
  const showMileage = hasOwnMileage(d);
  const yearTerm = yearMax > yearMin && d.meanYear != null ? t.model_year : undefined;
  const showYear = yearTerm != null;
  const flagRows = FLAG_TERMS.flatMap((f) => {
    const term = t[f];
    return term && varies(d.shares[f], d.nSales) ? [{ f, term }] : [];
  });
  const years = showYear ? Array.from({ length: yearMax - yearMin + 1 }, (_, i) => yearMin + i) : [];

  return shell(
    <>
      <p className="text-[11px] text-muted-foreground">Estimate for this car</p>
      <p className="hero-number text-[28px] leading-tight text-foreground" data-testid="price-estimate">
        {formatUsd(Math.round(estimate))}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {Math.abs(delta) < 0.005 ? (
          <>At the model median.</>
        ) : (
          <>
            <span className="font-mono tabular-nums text-foreground">{formatEffect(delta)}</span> against the
            model median of <span className="tabular-nums">{formatUsd(median)}</span>.
          </>
        )}
      </p>

      <ul className="mt-4 space-y-4 border-t border-border pt-4">
        {showMileage && (
          <Row label={TERM_LABELS.mileage} effect={`${formatEffect(perDoubling(d.mileageElasticity))} per doubling`}>
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                aria-label="Odometer, miles"
                placeholder={formatCount(d.refMiles as number)}
                value={miles}
                onChange={(e) => setMiles(e.target.value)}
                className="h-8 w-28 rounded-md border border-border bg-background px-2 font-mono text-xs tabular-nums text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring max-md:h-10"
              />
              <span className="text-[11px] text-muted-foreground">
                mi · typical {formatCount(d.refMiles as number)}
              </span>
            </div>
          </Row>
        )}

        {yearTerm && (
          <Row
            label={TERM_LABELS.model_year}
            effect={`${formatEffect(pctEffect(yearTerm.coef))} per year`}
            weak={!isSignificant(yearTerm)}
          >
            <select
              aria-label="Model year"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="h-8 rounded-md border border-border bg-background px-2 font-mono text-xs tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring max-md:h-10"
            >
              <option value="">Typical</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </Row>
        )}

        {flagRows.map(({ f, term }) => (
          <Row
            key={f}
            label={TERM_LABELS[f]}
            effect={formatEffect(pctEffect(term.coef))}
            weak={!isSignificant(term)}
          >
            <ChoiceChips
              label={TERM_LABELS[f]}
              value={flags[f] ?? "typical"}
              onChange={(next) => setFlags((prev) => ({ ...prev, [f]: next }))}
            />
          </Row>
        ))}
      </ul>

      <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground/80">
        Weights compare sales of the same model in the same year. They are associations, not causes:
        sellers keep a reserve on their best cars. Condition, colour and title status are not in BaT&rsquo;s
        results, so they are not weighed.{" "}
        <Link to="/methodology#price-model" className="underline underline-offset-4 hover:text-foreground">
          How it works
        </Link>
      </p>
    </>,
  );
};

export default PriceModelPanel;
