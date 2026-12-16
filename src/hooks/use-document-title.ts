import { useEffect } from "react";

export function useDocumentTitle(title: string | null | undefined, site = "Borsa Auto") {
  useEffect(() => {
    document.title = title ? `${title} · ${site}` : site;
  }, [title, site]);
}
