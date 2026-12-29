import type { ReactNode } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { supabaseFake } from "@/test/supabaseFake";
import { waitFor } from "@/test/renderHook";
import { sleep } from "@/lib/timers";
import CommandPalette from "@/components/command/CommandPalette";
import ResearchBrief from "./ResearchBrief";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/components/layout/AppLayout", () => ({ default: ({ children }: { children: ReactNode }) => children }));

let root: Root;
afterEach(() => {
  act(() => root.unmount());
  supabaseFake.reset();
  vi.unstubAllGlobals();
});

function render(element: ReactNode, path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const container = document.createElement("div");
  root = createRoot(container);
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  return { container, client };
}

it.each(["/research/make/porsche", "/research/market/latest"])("says %s is unavailable when its data fails to load", async (path) => {
  supabaseFake.respond(() => ({ error: { code: "57014", message: "timeout" } }));
  const { container } = render(
    <Routes>
      <Route path="/research/:kind/:slug" element={<ResearchBrief />} />
    </Routes>,
    path,
  );
  await waitFor(() => expect(container).toHaveTextContent("This brief is unavailable right now."));
  expect(container).not.toHaveTextContent("No brief here");
});

it.each(["/research/make/porsche", "/research/market/latest"])("keeps %s on screen when a background refresh fails", async (path) => {
  let failing = false;
  const scope = path.includes("make") ? { kind: "make", key: "Porsche" } : { kind: "market", key: "all" };
  const period = { ...scope, period_end: "2026-11-01", sold: 200, bid_to: 20, median_price: 80_000, sold_usd: 16_000_000, models: 12 };
  supabaseFake.respond((call) => {
    if (failing) return { error: { code: "57014", message: "timeout" } };
    if (call.table === "research_stats") {
      return { data: [
        { ...period, period: "ttm", period_start: "2025-12-01" },
        { ...period, period: "month", period_start: "2026-11-01" },
      ] };
    }
    if (call.table === "research_top_sales") {
      return { data: [{ ...scope, period: "ttm", period_start: "2025-12-01", rank: 1, id: 1, slug: "porsche/959", make: "Porsche", model: "959", year: 1988, title: "1988 Porsche 959", url: null, price: 2_000_000, sold_date: "2026-05-01" }] };
    }
    if (call.table === "research_price_bands") return { data: [{ band: 3, sold: 200 }] };
    return { data: [] };
  });
  const { container, client } = render(
    <Routes>
      <Route path="/research/:kind/:slug" element={<ResearchBrief />} />
    </Routes>,
    path,
  );
  await waitFor(() => expect(container).toHaveTextContent("Porsche 959"));
  await waitFor(() => expect(client.isFetching()).toBe(0));
  const before = container.textContent;
  failing = true;
  await act(() => client.invalidateQueries());
  await act(() => sleep(20));
  expect(client.getQueryCache().getAll().some((q) => q.state.status === "error")).toBe(true);
  expect(container.textContent).toBe(before);
});

it("does not claim a search has no match when the model list fails to load", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  supabaseFake.respond(() => ({ error: { code: "57014", message: "timeout" } }));
  render(<CommandPalette open onOpenChange={() => {}} />, "/");
  await waitFor(() => expect(document.body).toHaveTextContent("Market data is unavailable right now."));
  expect(document.body).not.toHaveTextContent("No model or make matches that.");
});

it("keeps saying a search has no match when a background refresh fails", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  supabaseFake.respond(() => ({ data: [] }));
  const { client } = render(<CommandPalette open onOpenChange={() => {}} />, "/");
  await waitFor(() => expect(document.body).toHaveTextContent("No model or make matches that."));
  supabaseFake.respond(() => ({ error: { code: "57014", message: "timeout" } }));
  await act(() => client.invalidateQueries());
  await act(() => sleep(20));
  expect(client.getQueryCache().getAll().some((q) => q.state.status === "error")).toBe(true);
  expect(document.body).toHaveTextContent("No model or make matches that.");
});
