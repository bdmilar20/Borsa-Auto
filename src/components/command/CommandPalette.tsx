import { useMemo, useState, type RefObject } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import MakeMark from "@/components/shared/MakeMark";
import ModelThumb from "@/components/shared/ModelThumb";
import { useMarketModels } from "@/lib/auctionsQueries";
import { describe } from "@/lib/carContext";
import { formatUsd } from "@/lib/marketMetrics";
import { matchesQuery } from "@/lib/modelSearch";
import { toInterests, usePreferences } from "@/lib/preferences";
import { rankByRelevance } from "@/lib/relevance";

const MODEL_LIMIT = 30;
const SUGGESTED = 8;
const MAKE_LIMIT = 4;

/**
 * ⌘K: jump to any model or make. Results are ranked by relevance (how actively a
 * model trades, boosted for what the user follows), so the cars people actually
 * look for come first. Filtering is ours rather than cmdk's: the market is a few
 * thousand models and cmdk's fuzzy scorer would reorder what we already ranked.
 */
interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The element to refocus on close; Radix only restores focus to a Dialog trigger. */
  returnFocus?: RefObject<HTMLElement | null>;
}

const CommandPalette = ({ open, onOpenChange, returnFocus }: CommandPaletteProps) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  // The palette mounts closed on every page, so it fetches the model list only
  // once opened (TopNav prefetches it on hover or focus of the search field).
  // After that the cached list serves every later open.
  const { data: models = [], isPending } = useMarketModels({ enabled: open });
  const { preferences } = usePreferences();

  const ranked = useMemo(() => rankByRelevance(models, toInterests(preferences)), [models, preferences]);

  const q = query.trim();
  const results = useMemo(
    () => (q ? ranked.filter((m) => matchesQuery(m, q)).slice(0, MODEL_LIMIT) : ranked.slice(0, SUGGESTED)),
    [ranked, q],
  );
  const makes = useMemo(() => {
    if (!q) return [];
    const needle = q.toLowerCase();
    return [...new Set(ranked.map((m) => m.make))].filter((m) => m.toLowerCase().includes(needle)).slice(0, MAKE_LIMIT);
  }, [ranked, q]);

  const go = (to: string) => {
    onOpenChange(false);
    setQuery("");
    navigate(to);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setQuery("");
      }}
    >
      <DialogContent
        className="top-[20%] max-w-xl translate-y-0 gap-0 overflow-hidden rounded-none p-0 [&>button]:hidden"
        onCloseAutoFocus={(event) => {
          const target = returnFocus?.current;
          if (target?.isConnected) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <DialogTitle className="sr-only">Search models</DialogTitle>
        <DialogDescription className="sr-only">Type a make, model or year, then press Enter to open it.</DialogDescription>
        <Command shouldFilter={false} className="rounded-none">
          <CommandInput value={query} onValueChange={setQuery} placeholder="Search models, makes or years…" />
          <CommandList className="max-h-[min(60vh,420px)]">
            <CommandEmpty>{isPending ? "Loading models…" : "No model or make matches that."}</CommandEmpty>
            {makes.length > 0 && (
              <CommandGroup heading="Makes">
                {makes.map((make) => (
                  <CommandItem key={make} value={`make:${make}`} onSelect={() => go(`/brand/${encodeURIComponent(make)}`)}>
                    <MakeMark make={make} size="sm" className="mr-3 rounded-sm" />
                    <span className="text-[13px]">{make}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {results.length > 0 && (
              <CommandGroup heading={q ? "Models" : "Most traded"}>
                {results.map((car) => (
                  <CommandItem key={car.id} value={car.id} onSelect={() => go(`/car/${car.id}`)} className="gap-3">
                    <ModelThumb slug={car.id} make={car.make} className="w-9" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] leading-tight">
                        {car.make} {car.model}
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-[10.5px] leading-tight text-muted-foreground">
                        {describe(car)}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[12px] tabular-nums text-muted-foreground">
                      {formatUsd(car.avgPrice)}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
};

export default CommandPalette;
