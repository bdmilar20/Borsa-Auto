import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { useFocusOnChange } from "@/hooks/use-focus-on-change";
import BrandLogo from "@/components/brand/BrandLogo";
import PanelMessage from "@/components/shared/PanelMessage";
import ReadyScreen from "@/components/onboarding/ReadyScreen";
import { BudgetQuestion, InterestsQuestion, OwnershipQuestion, UsesQuestion } from "@/components/onboarding/Questions";
import {
  EMPTY_ANSWERS,
  MAX_OWNED,
  QUESTION_HINTS,
  QUESTION_TITLES,
  answersFromPreferences,
  answersToPatch,
  type Answers,
} from "@/components/onboarding/answers";
import { starterWatchlist } from "@/components/onboarding/starter";
import { useMarketModels } from "@/lib/auctionsQueries";
import {
  newId,
  useGarage,
  useSaveGarageCar,
  usePreferences,
  useUpdatePreferences,
} from "@/lib/preferences";
import { useAuth } from "@/lib/useAuth";
import { setWatched, useWatchlist } from "@/lib/watchlist";
import { cn } from "@/lib/utils";
import { reportError } from "@/lib/reportError";


const QUESTIONS = ["uses", "interests", "owns", "budget"] as const;
type Step = (typeof QUESTIONS)[number] | "ready";
const STEPS: Step[] = [...QUESTIONS, "ready"];

const primary =
  "inline-flex h-11 items-center justify-center bg-foreground px-6 font-mono text-[11px] uppercase tracking-[0.1em] text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-40";
const quiet =
  "inline-flex h-11 items-center justify-center px-3 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-40";

const CLEARED: Record<(typeof QUESTIONS)[number], Partial<Answers>> = {
  uses: { uses: [] },
  interests: { makes: [], eras: [] },
  owns: { owns: null, owned: [] },
  budget: { budget: null },
};

const isAnswered = (step: (typeof QUESTIONS)[number], a: Answers) => {
  switch (step) {
    case "uses":
      return a.uses.length > 0;
    case "interests":
      return a.makes.length > 0 || a.eras.length > 0;
    case "owns":
      return a.owns !== null;
    case "budget":
      return a.budget !== null;
  }
};

const Onboarding = () => {
  const navigate = useNavigate();
  const userId = useAuth().session?.user.id;
  const { preferences, source, unavailable } = usePreferences();
  const prefsLoaded = source !== undefined;
  const updatePreferences = useUpdatePreferences();
  const { garage, source: garageSource, refetch: refetchGarage } = useGarage();
  const saveGarageCar = useSaveGarageCar();
  const modelsQuery = useMarketModels();
  const models = useMemo(() => modelsQuery.data ?? [], [modelsQuery.data]);
  const watchlist = useWatchlist();

  const [stepIndex, setStepIndex] = useState(0);
  const [hydrated, setHydrated] = useState(prefsLoaded);
  const [answers, setAnswers] = useState<Answers>(() =>
    prefsLoaded ? answersFromPreferences(preferences) : EMPTY_ANSWERS,
  );
  if (prefsLoaded && !hydrated) {
    setHydrated(true);
    setAnswers(answersFromPreferences(preferences));
  }
  const [unchecked, setUnchecked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useDocumentTitle("Welcome");

  useFocusOnChange(headingRef, stepIndex);

  const step = STEPS[stepIndex];
  const isReady = step === "ready";
  const patch = (p: Partial<Answers>) => setAnswers((a) => ({ ...a, ...p }));
  const next = () => setStepIndex((i) => Math.min(STEPS.length - 1, i + 1));
  const back = () => setStepIndex((i) => Math.max(0, i - 1));

  const { makes, eras, budget } = answers;
  const starter = useMemo(() => starterWatchlist(models, { makes, eras, budget }, 6), [models, makes, eras, budget]);
  const selectedIds = starter.map((m) => m.id).filter((id) => !unchecked.includes(id));

  const onboardedAt = preferences.onboardedAt ?? new Date().toISOString();

  const skipQuestion = () => {
    if (step !== "ready") patch(CLEARED[step]);
    next();
  };

  const skipForNow = async () => {
    setBusy(true);
    setError(null);
    try {
      await updatePreferences.mutateAsync({ ...answersToPatch(answers), onboardedAt });
      navigate("/dashboard", { replace: true });
    } catch (error) {
      reportError("onboarding.skip", error);
      setError("We could not save that. Try again.");
      setBusy(false);
    }
  };

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      const needsGarage = answers.owned.length > 0 && garageSource === undefined;
      const owned = needsGarage ? ((await refetchGarage({ throwOnError: true })).data?.value ?? []) : garage;
      await updatePreferences.mutateAsync({ ...answersToPatch(answers), onboardedAt });
      for (const id of selectedIds) if (!watchlist.includes(id)) void setWatched(userId ?? null, id, true);
      for (const o of answers.owned.slice(0, MAX_OWNED)) {
        const already = owned.some((g) => g.modelSlug === o.slug && g.year === o.year);
        if (already) continue;
        await saveGarageCar.mutateAsync({
          id: newId(),
          modelSlug: o.slug,
          year: o.year,
          purchasePrice: null,
          purchaseDate: null,
          notes: null,
        });
      }
      navigate("/dashboard", { replace: true });
    } catch (error) {
      reportError("onboarding.finish", error);
      setError("We could not save that. Try again.");
      setBusy(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Enter" || busy) return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "BUTTON" || tag === "INPUT" || tag === "A") return;
    if (isReady) void finish();
    else if (isAnswered(step, answers)) next();
  };

  const title = isReady ? "Your dashboard is ready" : QUESTION_TITLES[step];
  const hint = isReady ? "This is what we built from your answers." : QUESTION_HINTS[step];

  if (unavailable) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black px-5">
        <PanelMessage>Your settings are unavailable right now.</PanelMessage>
      </div>
    );
  }

  return (
    <div onKeyDown={onKeyDown} className="fixed inset-0 z-50 overflow-y-auto bg-black text-foreground">
      <div
        role="progressbar"
        aria-label="Setup progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(((stepIndex + 1) / STEPS.length) * 100)}
        className="fixed inset-x-0 top-0 z-10 h-0.5 bg-border"
      >
        <div className="h-full bg-foreground transition-[width] duration-300" style={{ width: `${((stepIndex + 1) / STEPS.length) * 100}%` }} />
      </div>

      <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col px-5 pb-10 pt-6 sm:px-8">
        <header className="flex items-center justify-between">
          <BrandLogo wordmarkClassName="text-[12px]" markClassName="h-[18px] w-[18px]" />
          <button type="button" onClick={skipForNow} disabled={busy} className={quiet}>
            Skip for now
          </button>
        </header>

        <main className="flex flex-1 flex-col justify-center py-10 sm:py-16">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="max-w-3xl font-display text-[32px] leading-[1.1] tracking-tight text-foreground outline-none sm:text-5xl"
          >
            {title}
          </h1>
          <p className="mt-3 max-w-xl text-sm text-muted-foreground">{hint}</p>

          <div className={cn("mt-8 sm:mt-10", step === "interests" && "max-w-3xl")}>
            {step === "uses" && <UsesQuestion answers={answers} onChange={patch} />}
            {step === "interests" && <InterestsQuestion answers={answers} onChange={patch} models={models} loading={modelsQuery.isPending} unavailable={modelsQuery.isLoadingError} />}
            {step === "owns" && <OwnershipQuestion answers={answers} onChange={patch} models={models} />}
            {step === "budget" && <BudgetQuestion answers={answers} onChange={patch} />}
            {isReady && (
              <ReadyScreen
                starter={starter}
                selected={selectedIds}
                onToggle={(id) => setUnchecked((u) => (u.includes(id) ? u.filter((x) => x !== id) : [...u, id]))}
                answers={answers}
                models={models}
                loading={modelsQuery.isPending}
                unavailable={modelsQuery.isLoadingError}
              />
            )}
          </div>
          {error && (
            <p role="alert" className="mt-6 text-sm text-foreground">
              {error}
            </p>
          )}
        </main>

        <footer className="flex flex-wrap items-center gap-2 border-t border-border pt-5">
          <button type="button" onClick={back} disabled={stepIndex === 0 || busy} className={quiet}>
            Back
          </button>
          <div className="ml-auto flex items-center gap-2">
            {!isReady && (
              <button type="button" onClick={skipQuestion} className={quiet}>
                Skip
              </button>
            )}
            {isReady ? (
              <button type="button" onClick={finish} disabled={busy} className={primary}>
                {busy ? "Saving…" : "Open my dashboard"}
              </button>
            ) : (
              <button type="button" onClick={next} disabled={!isAnswered(step, answers)} className={primary}>
                Continue
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};

export default Onboarding;
