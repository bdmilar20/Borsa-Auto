import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import PanelMessage from "@/components/shared/PanelMessage";
import RangeChips from "@/components/shared/RangeChips";
import { useMarketModels } from "@/lib/auctionsQueries";
import { CHART_RANGES } from "@/lib/marketMetrics";
import { useUpdatePreferences, usePreferences, type Density } from "@/lib/preferences";
import ChipToggle from "./ChipToggle";
import { QUESTION_TITLES, answersFromPreferences, answersToEdit, type Answers } from "./answers";
import { BudgetQuestion, InterestsQuestion, OwnershipQuestion, UsesQuestion } from "./Questions";

const DENSITIES: { key: Density; label: string }[] = [
  { key: "comfortable", label: "Comfortable" },
  { key: "compact", label: "Compact" },
];

const Field = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="space-y-3">
    <h3 className="text-sm font-medium text-foreground">{title}</h3>
    {children}
  </div>
);

const PreferencesForm = () => {
  const navigate = useNavigate();
  const { preferences, source, unavailable, saveStatus } = usePreferences();
  const update = useUpdatePreferences();
  const { data, isPending, isLoadingError } = useMarketModels();
  const models = useMemo(() => data ?? [], [data]);
  const answers = useMemo(() => answersFromPreferences(preferences), [preferences]);

  const change = (patch: Partial<Answers>) => update.mutate(answersToEdit(answers, patch));

  if (unavailable) return <PanelMessage>Your settings are unavailable right now.</PanelMessage>;

  return (
    <div className="space-y-8">
      <Field title={QUESTION_TITLES.uses}>
        <UsesQuestion answers={answers} onChange={change} />
      </Field>
      <Field title={QUESTION_TITLES.interests}>
        <InterestsQuestion answers={answers} onChange={change} models={models} loading={isPending} unavailable={isLoadingError} />
      </Field>
      <Field title={QUESTION_TITLES.owns}>
        <OwnershipQuestion answers={answers} onChange={change} models={models} editCars={false} />
      </Field>
      <Field title={QUESTION_TITLES.budget}>
        <BudgetQuestion answers={answers} onChange={change} />
      </Field>

      <Field title="Default time range">
        <RangeChips
          value={preferences.defaultRange}
          onChange={(defaultRange) => update.mutate({ defaultRange })}
          options={CHART_RANGES}
          label="Default time range"
        />
      </Field>

      <Field title="Density">
        <div role="group" aria-label="Density" className="flex flex-wrap gap-2">
          {DENSITIES.map((d) => (
            <ChipToggle key={d.key} selected={preferences.density === d.key} onToggle={() => update.mutate({ density: d.key })}>
              {d.label}
            </ChipToggle>
          ))}
        </div>
      </Field>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-border pt-6">
        <button
          type="button"
          onClick={() => navigate("/welcome")}
          className="inline-flex h-10 items-center justify-center border border-border px-4 font-mono text-[11px] uppercase tracking-[0.1em] text-foreground transition-colors hover:border-border-hover"
        >
          Restart onboarding
        </button>
        {source && (
          <p aria-live="polite" className="text-xs text-muted-foreground">
            {saveStatus === "pending"
              ? "Saving…"
              : saveStatus === "error"
                ? "Your last change was not saved. Try again."
                : source === "supabase"
                  ? "Saved to your account"
                  : "Saved on this device until account sync is enabled"}
          </p>
        )}
      </div>
    </div>
  );
};

export default PreferencesForm;
