import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { Link } from "react-router-dom";
import ModelPicker from "@/components/garage/ModelPicker";
import MakeMark from "@/components/shared/MakeMark";
import type { MarketModel } from "@/lib/marketModel";
import ChipToggle from "./ChipToggle";
import {
  BUDGETS,
  ERAS,
  MAX_OWNED,
  PREFER_NOT,
  QUESTION_TITLES,
  eraSelected,
  toggleEra,
  toggleIn,
  USES,
  type Answers,
} from "./answers";
import { allMakes, topMakes } from "./starter";

/**
 * The four questions as controlled components. Onboarding shows one per screen;
 * Settings stacks them. Each edits a slice of `Answers` through `onChange`.
 */

export interface QuestionProps {
  answers: Answers;
  onChange: (patch: Partial<Answers>) => void;
}

interface WithModels extends QuestionProps {
  models: MarketModel[];
}

const Group = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-2">
    {children}
  </div>
);

export const UsesQuestion = ({ answers, onChange }: QuestionProps) => (
  <Group label={QUESTION_TITLES.uses}>
    {USES.map((u) => (
      <ChipToggle key={u.key} selected={answers.uses.includes(u.key)} onToggle={() => onChange({ uses: toggleIn(answers.uses, u.key) })}>
        {u.label}
      </ChipToggle>
    ))}
  </Group>
);

export const InterestsQuestion = ({ answers, onChange, models }: WithModels) => {
  const [search, setSearch] = useState("");
  const top = useMemo(() => topMakes(models, 24), [models]);
  const every = useMemo(() => allMakes(models), [models]);

  // Selected makes outside the top list stay visible so they can be unselected.
  const extra = answers.makes.filter((m) => !top.includes(m));
  const shownMakes = [...top, ...extra];
  const found = search.trim()
    ? every.filter((m) => m.toLowerCase().includes(search.trim().toLowerCase()) && !shownMakes.includes(m)).slice(0, 12)
    : [];

  const makeChip = (make: string) => (
    <ChipToggle key={make} selected={answers.makes.includes(make)} onToggle={() => onChange({ makes: toggleIn(answers.makes, make) })}>
      {/* Decorative here: the make's name is the button's text. */}
      <span aria-hidden="true">
        <MakeMark make={make} size="sm" className="border-transparent bg-transparent" />
      </span>
      {make}
    </ChipToggle>
  );

  return (
    <div className="space-y-8">
      <div>
        <p className="section-label mb-3">Makes</p>
        {models.length === 0 ? (
          <p className="text-sm text-muted-foreground">Loading makes…</p>
        ) : (
          <Group label="Makes you follow">{shownMakes.map(makeChip)}</Group>
        )}
        {models.length > 0 && (
          <div className="mt-4 max-w-sm">
            <input
              type="search"
              aria-label="Search more makes"
              placeholder="Search more makes"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 w-full border border-border bg-transparent px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
            />
            {search.trim() && (
              <div className="mt-3">
                {found.length > 0 ? (
                  <Group label="Matching makes">{found.map(makeChip)}</Group>
                ) : (
                  <p className="text-sm text-muted-foreground">No other make matches “{search.trim()}”.</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      <div>
        <p className="section-label mb-3">Eras</p>
        <Group label="Eras you follow">
          {ERAS.map((era) => (
            <ChipToggle
              key={era.label}
              selected={eraSelected(answers.eras, era.decades)}
              onToggle={() => onChange({ eras: toggleEra(answers.eras, era.decades) })}
            >
              {era.label}
            </ChipToggle>
          ))}
        </Group>
      </div>
    </div>
  );
};

const OWNS: { key: NonNullable<Answers["owns"]>; label: string }[] = [
  { key: "no", label: "No" },
  { key: "yes", label: "Yes" },
  { key: "prefer_not_to_say", label: "Prefer not to say" },
];

interface OwnershipProps extends WithModels {
  /** Onboarding adds cars here; Settings leaves that to the Garage. */
  editCars?: boolean;
}

export const OwnershipQuestion = ({ answers, onChange, models, editCars = true }: OwnershipProps) => {
  const bySlug = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const full = answers.owned.length >= MAX_OWNED;

  const add = (m: MarketModel) => {
    if (full) return;
    onChange({ owned: [...answers.owned, { slug: m.id, year: m.yearStart || null }] });
  };
  const setYear = (i: number, raw: string) => {
    const year = Number(raw.replace(/\D/g, "").slice(0, 4)) || null;
    onChange({ owned: answers.owned.map((o, j) => (j === i ? { ...o, year } : o)) });
  };
  const remove = (i: number) => onChange({ owned: answers.owned.filter((_, j) => j !== i) });

  return (
    <div className="space-y-6">
      <Group label={QUESTION_TITLES.owns}>
        {OWNS.map((o) => (
          <ChipToggle
            key={o.key}
            selected={answers.owns === o.key}
            onToggle={() => onChange({ owns: answers.owns === o.key ? null : o.key })}
          >
            {o.label}
          </ChipToggle>
        ))}
      </Group>

      {answers.owns === "yes" && !editCars && (
        <p className="text-sm text-muted-foreground">
          Add and edit the cars you own in your{" "}
          <Link to="/garage" className="text-foreground underline underline-offset-4">
            Garage
          </Link>
          .
        </p>
      )}

      {answers.owns === "yes" && editCars && (
        <div className="max-w-xl space-y-4">
          {answers.owned.length > 0 && (
            <ul className="divide-y divide-border border border-border">
              {answers.owned.map((o, i) => {
                const m = bySlug.get(o.slug);
                return (
                  <li key={`${o.slug}-${i}`} className="flex items-center gap-3 px-3.5 py-2.5">
                    <MakeMark make={m?.make ?? o.slug.split("/")[0]} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                      {m ? `${m.make} ${m.model}` : o.slug}
                    </span>
                    <label className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
                      Year
                      <input
                        inputMode="numeric"
                        aria-label={`Year of ${m ? `${m.make} ${m.model}` : o.slug}`}
                        value={o.year ?? ""}
                        onChange={(e) => setYear(i, e.target.value)}
                        className="h-10 w-16 border border-border bg-transparent px-2 text-center font-mono text-sm tabular-nums text-foreground focus:border-foreground focus:outline-none"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => remove(i)}
                      aria-label={`Remove ${m ? `${m.make} ${m.model}` : o.slug}`}
                      className="p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {full ? (
            <p className="text-sm text-muted-foreground">That is {MAX_OWNED} cars. Add more later in your Garage.</p>
          ) : (
            <ModelPicker
              models={models}
              label="Search for a car you own"
              placeholder="Search make or model, e.g. 911 or S2000"
              onPick={add}
              excludeIds={answers.owned.map((o) => o.slug)}
            />
          )}
        </div>
      )}
    </div>
  );
};

export const BudgetQuestion = ({ answers, onChange }: QuestionProps) => (
  <Group label={QUESTION_TITLES.budget}>
    {BUDGETS.map((b) => (
      <ChipToggle key={b.key} selected={answers.budget === b.key} onToggle={() => onChange({ budget: answers.budget === b.key ? null : b.key })}>
        {b.label}
      </ChipToggle>
    ))}
    <ChipToggle selected={answers.budget === PREFER_NOT} onToggle={() => onChange({ budget: answers.budget === PREFER_NOT ? null : PREFER_NOT })}>
      Prefer not to say
    </ChipToggle>
  </Group>
);
