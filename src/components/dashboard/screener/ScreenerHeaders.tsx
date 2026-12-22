import { cn } from "@/lib/utils";
import type { SortKey } from "./screenerModel";

export const PlainHeader = ({ children, align = "right", className }: { children: string; align?: "left" | "right"; className?: string }) => (
  <th
    scope="col"
    className={cn(
      "h-8 whitespace-nowrap px-4 text-[10.5px] font-medium uppercase tracking-[0.1em] text-muted-foreground",
      align === "right" ? "text-right" : "text-left",
      className,
    )}
  >
    {children}
  </th>
);

interface SortHeaderProps {
  label: string;
  k: SortKey;
  sortKey: SortKey;
  sortAsc: boolean;
  onSort: (key: SortKey) => void;
  align?: "left" | "right";
  className?: string;
}

export const SortHeader = ({ label, k, sortKey, sortAsc, onSort, align = "right", className }: SortHeaderProps) => {
  const active = sortKey === k;
  return (
    <th
      scope="col"
      aria-sort={active ? (sortAsc ? "ascending" : "descending") : "none"}
      className={cn(
        "group h-8 cursor-pointer select-none whitespace-nowrap px-4 text-[10.5px] font-medium uppercase tracking-[0.1em]",
        align === "right" ? "text-right" : "text-left",
        className,
      )}
      onClick={() => onSort(k)}
    >
      <button
        type="button"
        title={`Sort by ${label}`}
        className={cn(
          "inline-flex items-center gap-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
          active ? "text-foreground" : "text-muted-foreground group-hover:text-foreground",
        )}
      >
        {label}
        <span
          aria-hidden
          className={cn(
            "text-[9px] leading-none transition-opacity duration-150",
            active ? "opacity-100" : "opacity-0 group-hover:opacity-60",
          )}
        >
          {active && sortAsc ? "▲" : "▼"}
        </span>
      </button>
    </th>
  );
};
