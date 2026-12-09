import { useId, useMemo, useState, type KeyboardEvent } from "react";
import MakeMark from "@/components/shared/MakeMark";
import { describe } from "@/lib/carContext";
import type { MarketModel } from "@/lib/marketModel";
import { searchModels } from "./search";
import { cn } from "@/lib/utils";

interface ModelPickerProps {
  models: MarketModel[];
  onPick: (model: MarketModel) => void;
  label: string;
  placeholder?: string;
  autoFocus?: boolean;
  /** Models already chosen, left out of the results. */
  excludeIds?: string[];
  className?: string;
}

/** A combobox over the live model list: type, arrow to a result, Enter to pick. */
const ModelPicker = ({ models, onPick, label, placeholder = "Search make or model", autoFocus, excludeIds, className }: ModelPickerProps) => {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = useMemo(() => searchModels(models, query, excludeIds), [models, query, excludeIds]);

  const pick = (m: MarketModel) => {
    onPick(m);
    setQuery("");
    setActive(0);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && results.length) {
      e.preventDefault();
      setActive((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp" && results.length) {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && results[active]) {
      e.preventDefault();
      pick(results[active]);
    } else if (e.key === "Escape" && query) {
      e.preventDefault();
      e.stopPropagation();
      setQuery("");
    }
  };

  return (
    <div className={cn("relative", className)}>
      <input
        type="text"
        role="combobox"
        aria-label={label}
        aria-expanded={results.length > 0}
        aria-controls={listId}
        aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        autoFocus={autoFocus}
        value={query}
        placeholder={placeholder}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        className="h-11 w-full border border-border bg-transparent px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
      />
      {query.trim() && (
        <ul
          id={listId}
          role="listbox"
          aria-label={`${label} results`}
          className="mt-1 max-h-72 overflow-y-auto border border-border bg-surface"
        >
          {results.length === 0 && <li className="px-3.5 py-3 text-sm text-muted-foreground">No model matches “{query.trim()}”.</li>}
          {results.map((m, i) => (
            <li
              key={m.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(m)}
              className={cn("flex cursor-pointer items-center gap-3 px-3.5 py-2.5", i === active && "bg-secondary")}
            >
              <MakeMark make={m.make} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-foreground">
                  {m.make} {m.model}
                </span>
                <span className="block truncate font-mono text-[11px] text-muted-foreground">{describe(m)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ModelPicker;
