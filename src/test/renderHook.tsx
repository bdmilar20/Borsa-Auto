import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { sleep } from "@/lib/timers";

// Tells React this is a test environment, so `act` flushes effects without warnings.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * Render a hook inside a fresh QueryClient (no retries, so a failed read fails
 * at once) and read its latest value from `result.current`. A small stand-in
 * for Testing Library's renderHook, which this repo does not depend on.
 */
export function renderHook<T>(hook: () => T, wrap?: (children: ReactNode) => ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const result = { current: undefined as T };
  function Probe() {
    result.current = hook();
    return null;
  }
  const container = document.createElement("div");
  const root = createRoot(container);
  const tree = createElement(QueryClientProvider, { client: queryClient }, wrap ? wrap(createElement(Probe)) : createElement(Probe));
  act(() => root.render(tree));
  return {
    result,
    queryClient,
    unmount: () => act(() => root.unmount()),
  };
}

/** Retry `check` inside `act` until it stops throwing, like Testing Library's waitFor. */
export async function waitFor(check: () => void, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  for (;;) {
    try {
      check();
      return;
    } catch (error) {
      if (Date.now() - start > timeoutMs) throw error;
      await act(() => sleep(10));
    }
  }
}
