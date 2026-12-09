import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ChipToggleProps {
  selected: boolean;
  onToggle: () => void;
  children: ReactNode;
  className?: string;
}

/**
 * A square, monotone toggle. Selected reads as a foreground border on a raised
 * ground: no colour, because colour in this app means price movement.
 */
const ChipToggle = ({ selected, onToggle, children, className }: ChipToggleProps) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onToggle}
    className={cn(
      "inline-flex min-h-10 items-center gap-2 border px-3.5 py-2 text-left text-sm transition-colors duration-150",
      "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
      selected
        ? "border-foreground bg-secondary text-foreground"
        : "border-border text-muted-foreground hover:border-border-hover hover:text-foreground",
      className,
    )}
  >
    {children}
  </button>
);

export default ChipToggle;
