import { useEffect } from "react";

export function useBodyDragCursor(cursor: string | null) {
  useEffect(() => {
    if (!cursor) return;
    const { style } = document.body;
    const prev = [style.cursor, style.userSelect];
    style.cursor = cursor;
    style.userSelect = "none";
    return () => {
      [style.cursor, style.userSelect] = prev;
    };
  }, [cursor]);
}
