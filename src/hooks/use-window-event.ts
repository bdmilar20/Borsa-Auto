import { useEffect, useRef } from "react";

export interface UseWindowEventOptions {
  capture?: boolean;
  enabled?: boolean;
}

export function useWindowEvent<K extends keyof WindowEventMap>(
  type: K,
  handler: (event: WindowEventMap[K]) => void,
  options?: UseWindowEventOptions,
) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  const capture = options?.capture;
  const enabled = options?.enabled ?? true;

  useEffect(() => {
    if (!enabled) return;
    const listener = (event: WindowEventMap[K]) => handlerRef.current(event);
    window.addEventListener(type, listener, { capture });
    return () => window.removeEventListener(type, listener, { capture });
  }, [type, capture, enabled]);
}
