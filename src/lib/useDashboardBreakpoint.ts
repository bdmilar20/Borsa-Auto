import { useSyncExternalStore } from "react";
import { GRID_BREAKPOINTS, type GridBreakpoint } from "@/lib/dashboardGrid";

/** A grid breakpoint, or `flow`: the one-column layout below `lg`. */
export type DashboardBreakpoint = GridBreakpoint | "flow";

const QUERIES = {
  xl: `(min-width: ${GRID_BREAKPOINTS.xl}px)`,
  lg: `(min-width: ${GRID_BREAKPOINTS.lg}px)`,
};

function read(): DashboardBreakpoint {
  if (typeof window === "undefined" || !window.matchMedia) return "lg";
  if (window.matchMedia(QUERIES.xl).matches) return "xl";
  if (window.matchMedia(QUERIES.lg).matches) return "lg";
  return "flow";
}

function subscribe(onChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const lists = [QUERIES.xl, QUERIES.lg].map((q) => window.matchMedia(q));
  for (const list of lists) list.addEventListener("change", onChange);
  return () => {
    for (const list of lists) list.removeEventListener("change", onChange);
  };
}

/** The dashboard's layout breakpoint for the current viewport, live. */
export const useDashboardBreakpoint = () => useSyncExternalStore(subscribe, read, () => "lg" as const);
