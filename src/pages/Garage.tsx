import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import CarSheet from "@/components/garage/CarSheet";
import OwnedCars from "@/components/garage/OwnedCars";
import WatchlistsPanel from "@/components/garage/WatchlistsPanel";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useMarketModels } from "@/lib/auctionsQueries";
import { cn } from "@/lib/utils";
import {
  useDeleteGarageCar,
  useGarage,
  usePreferences,
  useSaveGarageCar,
  type GarageCar,
} from "@/lib/preferences";

type Tab = "cars" | "watchlists";

const TABS: { key: Tab; label: string }[] = [
  { key: "cars", label: "Owned cars" },
  { key: "watchlists", label: "Saved watchlists" },
];

/**
 * The owner's view: cars they own with what the market says each model is worth,
 * and the watchlists they keep. Everything comes from `useGarage`, `useWatchlists`
 * and the live model table; nothing here is sample data.
 */
const Garage = () => {
  const [tab, setTab] = useState<Tab>("cars");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<GarageCar | null>(null);
  const [removing, setRemoving] = useState<GarageCar | null>(null);
  const [addSlug, setAddSlug] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();

  const { garage, source, isPending: garageLoading } = useGarage();
  const { preferences } = usePreferences();
  const save = useSaveGarageCar();
  const remove = useDeleteGarageCar();
  const modelsQuery = useMarketModels();
  const models = useMemo(() => modelsQuery.data ?? [], [modelsQuery.data]);

  useEffect(() => {
    document.title = "Garage · Borsa Auto";
  }, []);

  // A car page's "Add to My Garage" links here with ?add=<model slug>: open the
  // sheet with that model chosen, then drop the param so a refresh doesn't reopen it.
  const addParam = params.get("add");
  useEffect(() => {
    if (!addParam) return;
    setTab("cars");
    setEditing(null);
    setAddSlug(addParam);
    setSheetOpen(true);
    setParams({}, { replace: true });
  }, [addParam, setParams]);

  const openAdd = () => {
    setEditing(null);
    setAddSlug(null);
    setSheetOpen(true);
  };
  const openEdit = (car: GarageCar) => {
    setEditing(car);
    setSheetOpen(true);
  };

  const removingModel = models.find((m) => m.id === removing?.modelSlug);

  return (
    <AppLayout>
      <div className="max-w-6xl 2xl:max-w-7xl min-[2200px]:max-w-[1600px]">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[32px] leading-tight text-foreground">Garage</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              The cars you own and the models you watch, against live auction results.
            </p>
          </div>
        </div>

        <div role="tablist" aria-label="Garage sections" className="mt-8 flex gap-6 border-b border-border">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              id={`garage-tab-${t.key}`}
              aria-selected={tab === t.key}
              aria-controls={`garage-panel-${t.key}`}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                "-mb-px border-b-2 pb-3 max-md:min-h-10 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                tab === t.key ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`garage-panel-${tab}`} aria-labelledby={`garage-tab-${tab}`} className="mt-8">
          {tab === "cars" ? (
            <OwnedCars
              garage={garage}
              models={models}
              loading={garageLoading || modelsQuery.isPending}
              defaultRange={preferences.defaultRange}
              onAdd={openAdd}
              onEdit={openEdit}
              onRemove={setRemoving}
            />
          ) : (
            <WatchlistsPanel models={models} loading={modelsQuery.isPending} defaultRange={preferences.defaultRange} />
          )}
        </div>

        {tab === "cars" && source === "local" && (
          <p className="mt-6 text-xs text-muted-foreground">Saved on this device until account sync is enabled.</p>
        )}
      </div>

      <CarSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        models={models}
        car={editing}
        initialSlug={addSlug}
        onSave={async (input) => {
          await save.mutateAsync(input);
        }}
      />

      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {removingModel ? `${removingModel.make} ${removingModel.model}` : "this car"}?
            </AlertDialogTitle>
            <AlertDialogDescription>It leaves your Garage and the portfolio totals. The model is still tracked in the market data.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (removing) remove.mutate(removing.id);
                setRemoving(null);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
};

export default Garage;
