import { useEffect, useState } from "react";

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
