import { useCallback, useEffect, useRef } from "react";
import { after } from "@/lib/timers";

export function useTimeout() {
  const cancelRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cancelRef.current?.(), []);

  const cancel = useCallback(() => {
    cancelRef.current?.();
    cancelRef.current = null;
  }, []);

  const schedule = useCallback((ms: number, fn: () => void) => {
    cancelRef.current?.();
    cancelRef.current = after(ms, () => {
      cancelRef.current = null;
      fn();
    });
  }, []);

  return { schedule, cancel };
}
