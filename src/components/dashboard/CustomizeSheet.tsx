import { useState } from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff, GripVertical, SlidersHorizontal } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { PANEL_TITLES, isLocked, resolveOrder, type PanelId } from "@/lib/dashboardLayout";
import type { Density } from "@/lib/preferences";
import { cn } from "@/lib/utils";

interface CustomizeSheetProps {
  order: string[];
  hidden: string[];
  density: Density;
  onMove: (id: PanelId, direction: -1 | 1) => void;
  onReorder: (from: number, to: number) => void;
  onToggle: (id: PanelId) => void;
  onDensity: (density: Density) => void;
  onReset: () => void;
}

const iconButton =
  "flex h-7 w-7 items-center justify-center border border-border text-muted-foreground transition-colors hover:border-border-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-30 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

/**
 * Show, hide and reorder the dashboard's panels, and pick a density.
 *
 * Rows drag by their grip, using the platform's own drag and drop rather than a
 * library: six rows in a sheet do not justify a dependency, and HTML5 DnD gives
 * the drag image and auto-scroll for free. Drag is pointer-only, so the up/down
 * buttons stay — they are the keyboard and screen-reader path to the same
 * reordering, which is the reason not to replace them with a handle alone.
 *
 * Changes apply immediately and persist through `useUpdatePreferences`.
 */
const CustomizeSheet = ({ order, hidden, density, onMove, onReorder, onToggle, onDensity, onReset }: CustomizeSheetProps) => {
  const ids = resolveOrder(order);
  /** Row being dragged, and the row the pointer is currently over. */
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const endDrag = () => {
    setDragFrom(null);
    setDragOver(null);
  };

  const drop = (to: number) => {
    if (dragFrom !== null && dragFrom !== to) onReorder(dragFrom, to);
    endDrag();
  };

  return (
    <Sheet>
      <SheetTrigger
        className="inline-flex h-7 items-center gap-1.5 border border-border px-2.5 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground transition-colors hover:border-border-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} />
        Customize
      </SheetTrigger>
      <SheetContent side="right" className="w-full rounded-none border-border p-0 sm:max-w-sm">
        <SheetHeader className="border-b border-border p-5 text-left">
          <SheetTitle className="font-mono text-[11px] font-normal uppercase tracking-[0.14em] text-muted-foreground">
            Customize dashboard
          </SheetTitle>
          <SheetDescription className="text-xs leading-relaxed">
            Show or hide panels, and drag a row by its grip to reorder. The grid packs them to fit your screen.
          </SheetDescription>
        </SheetHeader>

        <ul className="divide-y divide-border">
          {ids.map((id, i) => {
            const off = hidden.includes(id) && !isLocked(id);
            return (
              <li
                key={id}
                draggable
                onDragStart={(e) => {
                  setDragFrom(i);
                  e.dataTransfer.effectAllowed = "move";
                  // Firefox refuses to start a drag without payload.
                  e.dataTransfer.setData("text/plain", id);
                }}
                onDragOver={(e) => {
                  if (dragFrom === null) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  setDragOver(i);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  drop(i);
                }}
                onDragEnd={endDrag}
                className={cn(
                  "flex items-center gap-2 px-5 py-2.5 transition-colors",
                  dragFrom === i && "opacity-40",
                  // A rule on the edge the row would land against.
                  dragOver === i && dragFrom !== null && dragFrom !== i &&
                    (dragFrom < i
                      ? "shadow-[inset_0_-2px_0_hsl(var(--foreground))]"
                      : "shadow-[inset_0_2px_0_hsl(var(--foreground))]"),
                )}
              >
                <GripVertical
                  aria-hidden
                  className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground/50 active:cursor-grabbing"
                  strokeWidth={1.5}
                />
                <span className={cn("min-w-0 flex-1 truncate text-[13px]", off ? "text-muted-foreground line-through" : "text-foreground")}>
                  {PANEL_TITLES[id]}
                </span>
                <button
                  type="button"
                  onClick={() => onToggle(id)}
                  disabled={isLocked(id)}
                  aria-pressed={!off}
                  aria-label={`${off ? "Show" : "Hide"} ${PANEL_TITLES[id]}`}
                  title={isLocked(id) ? "Always shown: its range buttons control the whole dashboard" : undefined}
                  className={iconButton}
                >
                  {off ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => onMove(id, -1)}
                  disabled={i === 0}
                  aria-label={`Move ${PANEL_TITLES[id]} up`}
                  className={iconButton}
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onMove(id, 1)}
                  disabled={i === ids.length - 1}
                  aria-label={`Move ${PANEL_TITLES[id]} down`}
                  className={iconButton}
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>

        <div className="border-t border-border px-5 py-4">
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Density</p>
          <div role="group" aria-label="Density" className="flex border border-border">
            {(["comfortable", "compact"] as Density[]).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={density === d}
                onClick={() => onDensity(d)}
                className={cn(
                  "flex-1 px-3 py-1.5 font-mono text-[11px] capitalize transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                  density === d ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-border px-5 py-4">
          <button
            type="button"
            onClick={onReset}
            className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            Reset layout
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default CustomizeSheet;
