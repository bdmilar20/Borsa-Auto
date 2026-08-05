import { useEffect, useRef, useState } from "react";

/**
 * `useState` that survives a reload.
 *
 * Sort order, filters and the selected time range are decisions the user made;
 * throwing them away on refresh is the difference between a tool and a demo.
 */
export function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    if (typeof window === "undefined") return initial;
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      // Malformed JSON left over from an older shape, or storage disabled.
      return initial;
    }
  });

  // Skip the write on mount: it would rewrite the value we just read, and on a
  // first visit it would persist a default the user never chose.
  const hydrated = useRef(false);
  useEffect(() => {
    if (!hydrated.current) {
      hydrated.current = true;
      return;
    }
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Private browsing or a full quota — persistence is a nicety, not a
      // requirement, so a failure here must not break the page.
    }
  }, [key, value]);

  return [value, setValue] as const;
}
