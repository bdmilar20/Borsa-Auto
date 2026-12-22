import type { ReactNode } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { supabaseFake } from "@/test/supabaseFake";
import { waitFor } from "@/test/renderHook";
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
  return container;
}

it.each(["/research/make/porsche", "/research/market/latest"])("says %s is unavailable when its data fails to load", async (path) => {
  supabaseFake.respond(() => ({ error: { code: "57014", message: "timeout" } }));
  const container = render(
    <Routes>
      <Route path="/research/:kind/:slug" element={<ResearchBrief />} />
    </Routes>,
    path,
  );
  await waitFor(() => expect(container).toHaveTextContent("This brief is unavailable right now."));
  expect(container).not.toHaveTextContent("No brief here");
});

it("does not claim a search has no match when the model list fails to load", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  supabaseFake.respond(() => ({ error: { code: "57014", message: "timeout" } }));
  render(<CommandPalette open onOpenChange={() => {}} />, "/");
  await waitFor(() => expect(document.body).toHaveTextContent("Market data is unavailable right now."));
  expect(document.body).not.toHaveTextContent("No model or make matches that.");
});
