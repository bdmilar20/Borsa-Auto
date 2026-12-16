import { useEffect, type RefObject } from "react";

export function useFocusOnChange(ref: RefObject<HTMLElement | null>, value: unknown) {
  useEffect(() => {
    ref.current?.focus();
  }, [ref, value]);
}
