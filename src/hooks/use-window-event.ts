import { useEffect, useRef } from "react";

export interface UseWindowEventOptions {
  capture?: boolean;
  passive?: boolean;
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
  const passive = options?.passive;
  const enabled = options?.enabled ?? true;

  useEffect(() => {
    if (!enabled) return;
    const listener = (event: WindowEventMap[K]) => handlerRef.current(event);
    const listenerOptions =
      capture === undefined && passive === undefined ? undefined : { capture, passive };
    window.addEventListener(type, listener, listenerOptions);
    return () => window.removeEventListener(type, listener, listenerOptions);
  }, [type, capture, passive, enabled]);
}
