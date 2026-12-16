import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { sleep } from "@/lib/timers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
