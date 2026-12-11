import { useEffect } from "react";

/** Sets the tab title as "<title> · Borsa Auto"; no title gives the bare name. */
export function useDocumentTitle(title: string | null | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · Borsa Auto` : "Borsa Auto";
  }, [title]);
}
