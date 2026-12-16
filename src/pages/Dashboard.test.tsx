import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PANEL_IDS } from "@/lib/dashboardLayout";
import type { RangeKey } from "@/lib/marketMetrics";
import Dashboard from "./Dashboard";

const mutate = vi.fn();
let preference: RangeKey;
vi.mock("@/lib/preferences", async (importOriginal) => {
  const { DEFAULT_PREFERENCES } = await importOriginal<typeof import("@/lib/preferences")>();
  return {
    DEFAULT_PREFERENCES,
    usePreferences: () => ({
      preferences: {
        ...DEFAULT_PREFERENCES,
        defaultRange: preference,
        layout: { order: [], hidden: PANEL_IDS.filter((id) => id !== "index") },
      },
    }),
    useUpdatePreferences: () => ({ mutate }),
  };
});
vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/layout/AppFooter", () => ({ default: () => null }));
vi.mock("@/components/dashboard/CustomizeSheet", () => ({ default: () => null }));
vi.mock("@/components/dashboard/HeadlineIndex", () => ({
  default: ({ range, onRangeChange }: { range: RangeKey; onRangeChange: (next: RangeKey) => void }) => (
    <button onClick={() => onRangeChange("5Y")}>{range}</button>
  ),
}));

const key = "borsa.dashboard.range";
afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([
  ["1Y", "6M", "6M"],
  ["5Y", "6M", "5Y"],
  ["3Y", "6M", "6M"],
  ["1Y", "3Y", "1Y"],
] as const)("resolves preference %s and legacy %s to %s, then writes both stores", (preferred, legacy, expected) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  preference = preferred;
  const setItem = vi.fn();
  vi.stubGlobal("localStorage", { getItem: (name: string) => name === key ? JSON.stringify(legacy) : null, setItem });
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(<TooltipProvider><Dashboard /></TooltipProvider>));
  try {
    const button = container.querySelector("button");
    expect(button).toHaveTextContent(expected);
    mutate.mockClear();
    act(() => button?.click());
    expect(mutate).toHaveBeenCalledWith({ defaultRange: "5Y" });
    expect(setItem).toHaveBeenCalledWith(key, JSON.stringify("5Y"));
  } finally {
    act(() => root.unmount());
  }
});
