import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import PanelMessage from "@/components/shared/PanelMessage";
import QuotedDelta from "@/components/shared/QuotedDelta";
import MakeMark from "@/components/shared/MakeMark";
import RangeChips from "@/components/shared/RangeChips";
import Sparkline from "@/components/shared/Sparkline";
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
import { describe } from "@/lib/carContext";
import { formatUsd, monthsIn, windowOf, type RangeKey } from "@/lib/marketMetrics";
import { quotedChange, type MarketModel } from "@/lib/marketModel";
import {
  DEFAULT_WATCHLIST_NAME,
  newId,
  useDeleteWatchlist,
  useSaveWatchlist,
  useWatchlists,
  type Watchlist,
} from "@/lib/preferences";
import { findDefaultWatchlist, isWatched, toggleWatch, useWatchlist } from "@/lib/watchlist";
import ModelPicker from "./ModelPicker";

interface WatchlistsPanelProps {
  models: MarketModel[];
  loading: boolean;
  unavailable: boolean;
  defaultRange: RangeKey;
}

interface ListView {
  list: Watchlist | null;
  name: string;
  slugs: string[];
}

const buttonCls =
  "inline-flex h-10 items-center justify-center border border-border px-4 font-mono text-[11px] uppercase tracking-[0.1em] text-foreground transition-colors hover:border-border-hover";
const iconButton =
  "p-2 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

const WatchlistsPanel = ({ models, loading, unavailable, defaultRange }: WatchlistsPanelProps) => {
  const { watchlists, source, isPending, isLoadingError } = useWatchlists();
  const loaded = !isPending && !isLoadingError;
  const save = useSaveWatchlist();
  const remove = useDeleteWatchlist();
  const defaultIds = useWatchlist();
  const [range, setRange] = useState<RangeKey>(defaultRange);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [adding, setAdding] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Watchlist | null>(null);

  const bySlug = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const months = monthsIn(range);

  const defaultList = findDefaultWatchlist(watchlists);
  const others = watchlists.filter((w) => w.id !== defaultList?.id);
  const views: ListView[] = [
    { list: null, name: DEFAULT_WATCHLIST_NAME, slugs: defaultIds },
    ...others.map((w) => ({ list: w, name: w.name, slugs: w.modelSlugs })),
  ];
  const nextPosition = Math.max(0, ...watchlists.map((w) => w.position)) + 1;

  const create = (e: FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    save.mutate({ id: newId(), name, modelSlugs: [], position: nextPosition });
    setNewName("");
    setCreating(false);
  };

  const rename = (e: FormEvent, w: Watchlist) => {
    e.preventDefault();
    const name = renameValue.trim();
    if (name && name !== w.name) save.mutate({ id: w.id, name, modelSlugs: w.modelSlugs, position: w.position });
    setRenaming(null);
  };

  const addModel = (v: ListView, m: MarketModel) => {
    if (v.list) save.mutate({ id: v.list.id, name: v.list.name, modelSlugs: [...v.list.modelSlugs, m.id], position: v.list.position });
    else if (!isWatched(m.id)) toggleWatch(m.id);
  };

  const removeModel = (v: ListView, slug: string) => {
    if (v.list) save.mutate({ id: v.list.id, name: v.list.name, modelSlugs: v.list.modelSlugs.filter((s) => s !== slug), position: v.list.position });
    else toggleWatch(slug);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <RangeChips value={range} onChange={setRange} options={["3M", "6M", "YTD", "1Y", "5Y"]} label="Change window for watchlists" />
        {creating ? (
          <form onSubmit={create} className="flex items-center gap-2">
            <input
              autoFocus
              aria-label="Watchlist name"
              placeholder="Name, e.g. Air-cooled"
              maxLength={60}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setCreating(false)}
              className="h-10 w-56 border border-border bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
            />
            <button type="submit" disabled={!newName.trim()} className={`${buttonCls} disabled:opacity-40`}>
              Create
            </button>
            <button type="button" onClick={() => setCreating(false)} className={buttonCls}>
              Cancel
            </button>
          </form>
        ) : (
          <button type="button" onClick={() => setCreating(true)} className={buttonCls}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            New watchlist
          </button>
        )}
      </div>

      {isLoadingError && <PanelMessage>Your watchlists are unavailable right now.</PanelMessage>}

      {views.map((v) => {
        const id = v.list?.id ?? "default";
        const list = v.list;
        const isRenaming = v.list && renaming === v.list.id;
        return (
          <section key={id} aria-labelledby={`wl-${id}`}>
            <div className="mb-3 flex items-center justify-between gap-3">
              {isRenaming && list ? (
                <form onSubmit={(e) => rename(e, list)} className="flex items-center gap-2">
                  <input
                    autoFocus
                    aria-label="New watchlist name"
                    maxLength={60}
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => e.key === "Escape" && setRenaming(null)}
                    className="h-10 w-56 border border-border bg-transparent px-3 text-sm text-foreground focus:border-foreground focus:outline-none"
                  />
                  <button type="submit" className={buttonCls}>
                    Save
                  </button>
                </form>
              ) : (
                <h2 id={`wl-${id}`} className="min-w-0 truncate text-base font-semibold text-foreground">
                  {v.name}{" "}
                  {loaded && <span className="ml-1 font-mono text-xs font-normal text-muted-foreground">{v.slugs.length}</span>}
                </h2>
              )}
              <div className="flex shrink-0 items-center">
                <button type="button" onClick={() => setAdding(adding === id ? null : id)} className={buttonCls}>
                  {adding === id ? "Done" : "Add a model"}
                </button>
                {list && (
                  <>
                    <button
                      type="button"
                      aria-label={`Rename ${v.name}`}
                      onClick={() => {
                        setRenaming(list.id);
                        setRenameValue(list.name);
                      }}
                      className={iconButton}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button type="button" aria-label={`Delete ${v.name}`} onClick={() => setPendingDelete(v.list)} className={iconButton}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {adding === id && (
              <ModelPicker
                className="mb-4 max-w-md"
                models={models}
                label={`Add a model to ${v.name}`}
                placeholder="Search make or model"
                autoFocus
                excludeIds={v.slugs}
                onPick={(m) => addModel(v, m)}
              />
            )}

            {v.slugs.length === 0 && isLoadingError ? null : v.slugs.length === 0 && isPending ? (
              <PanelMessage busy>Loading your watchlists…</PanelMessage>
            ) : v.slugs.length === 0 ? (
              <p className="border border-dashed border-border px-4 py-8 text-sm text-muted-foreground">
                {v.list
                  ? "Nothing here yet. Use Add a model, or star a model on its car page."
                  : "Nothing here yet. Star a model on any car page, or use Add a model."}
              </p>
            ) : (
              <ul className="divide-y divide-border border-y border-border">
                {v.slugs.map((slug) => {
                  const m = bySlug.get(slug);
                  const name = m ? `${m.make} ${m.model}` : slug;
                  const win = m ? windowOf(m.priceHistory, months) : [];
                  const change = m ? quotedChange(m, months) : null;
                  return (
                    <li key={slug} className="flex items-center gap-4 py-3">
                      <MakeMark make={m?.make ?? slug.split("/")[0]} size="sm" />
                      <div className="min-w-0 flex-1">
                        {m ? (
                          <Link to={`/car/${m.id}`} className="block truncate text-sm font-medium text-foreground hover:underline">
                            {name}
                          </Link>
                        ) : (
                          <p className="truncate text-sm text-foreground">{name}</p>
                        )}
                        <p className="truncate font-mono text-[11px] text-muted-foreground">
                          {m ? describe(m) : loading ? "Loading…" : unavailable ? "Market data is unavailable right now" : "No market data for this model"}
                        </p>
                      </div>
                      {m && (
                        <>
                          <span className="font-mono text-sm tabular-nums text-foreground">{formatUsd(m.avgPrice)}</span>
                          <QuotedDelta value={change} className="w-20 text-right font-mono text-xs" />
                          <div className="hidden sm:block">
                            {win.length > 1 && <Sparkline data={win} positive={change === null ? null : change >= 0} width={72} height={28} />}
                          </div>
                        </>
                      )}
                      <button type="button" aria-label={`Remove ${name} from ${v.name}`} onClick={() => removeModel(v, slug)} className={iconButton}>
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}

      {loaded && source === "local" && <p className="text-xs text-muted-foreground">Saved on this device until account sync is enabled.</p>}

      <AlertDialog open={pendingDelete !== null} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{pendingDelete?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>The list is removed. The models themselves are not affected.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingDelete) remove.mutate(pendingDelete.id);
                setPendingDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default WatchlistsPanel;
