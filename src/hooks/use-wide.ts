import { useEffect, useState } from "react";

/**
 * True from the `lg` breakpoint up. `AppLayout` always docks its right panel
 * beside the page, which at phone width squeezes the page to nothing; pages with
 * a panel use this to render it below the content instead.
 */
const QUERY = "(min-width: 1024px)";

export function useIsWide() {
  const [wide, setWide] = useState(() => (typeof window === "undefined" ? true : window.matchMedia(QUERY).matches));
  useEffect(() => {
    const mql = window.matchMedia(QUERY);
    const onChange = () => setWide(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return wide;
}
