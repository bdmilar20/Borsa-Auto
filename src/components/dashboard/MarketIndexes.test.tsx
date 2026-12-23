import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, onTestFinished, vi } from "vitest";
import MarketIndexes from "@/components/dashboard/MarketIndexes";
import { accountServer, isWrite } from "@/test/accounts";
import { defined } from "@/test/defined";
import { waitFor } from "@/test/renderHook";
import { supabaseFake } from "@/test/supabaseFake";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/test/supabaseFake")).supabaseFake.client,
}));
vi.mock("@/lib/useAuth", () => ({ useAuth: () => ({ session: { user: { id: "u1" } } }) }));
vi.mock("@/components/charts/StockChart", () => ({ default: () => null }));

it("does not send a refused pin again with the next pin", async () => {
  const server = accountServer({ user_preferences: [{ user_id: "u1", pinned_indexes: [] }] });
  const months = ["2026-08-01", "2026-09-01", "2026-10-01"];
  const rows = ["German", "Italian"].flatMap((segment) =>
    months.map((month_start, i) => ({ segment, month_start, level: 100 + i, constituents: 50, window_sales: 500, published: true, provisional: false })),
  );
  let refuse = () => {};
  const held = new Promise<void>((resolve) => { refuse = resolve; });
  let first = true;
  supabaseFake.respond((call) => {
    if (call.table !== "user_preferences") return { data: rows };
    if (!first || !isWrite(call)) return server.handle(call);
    first = false;
    return held.then(() => ({ error: { code: "500" } }));
  });
  const container = document.createElement("div");
  const root = createRoot(container);
  onTestFinished(() => act(() => root.unmount()));
  act(() => root.render(<QueryClientProvider client={new QueryClient()}><MarketIndexes range="1M" /></QueryClientProvider>));
  const pin = (name: string) => act(() => defined(container.querySelector<HTMLButtonElement>(`[aria-label="Pin ${name} Index to the top"]`)).click());
  await waitFor(() => expect(container.querySelector('[aria-label="Pin German Index to the top"]')).not.toBeNull());
  pin("German");
  await waitFor(() => expect(container.querySelector('[aria-label="Unpin German Index"]')).not.toBeNull());
  pin("Italian");
  await act(async () => refuse());
  await waitFor(() => expect(server.tables.user_preferences[0].pinned_indexes).toEqual(["Italian"]));
});
