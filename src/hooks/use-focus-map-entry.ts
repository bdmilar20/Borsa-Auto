import { useEffect, type MutableRefObject, type RefObject } from "react";

export function useFocusMapEntry<K>(
  mapRef: RefObject<Map<K, HTMLElement>>,
  pendingKeyRef: MutableRefObject<K | null>,
  trigger: unknown,
) {
  useEffect(() => {
    if (pendingKeyRef.current === null) return;
    mapRef.current?.get(pendingKeyRef.current)?.focus();
    pendingKeyRef.current = null;
  }, [mapRef, pendingKeyRef, trigger]);
}
