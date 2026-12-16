import { createContext, useContext, type PointerEvent, type ReactNode } from "react";

export type PanelFrame = "grid" | "flow";

export const PanelFrameContext = createContext<PanelFrame>("flow");
export const usePanelFrame = () => useContext(PanelFrameContext);

export interface PanelChrome {
  editing: boolean;
  handle?: ReactNode;
  onHeaderPointerDown?: (event: PointerEvent<HTMLElement>) => void;
}

export const PanelChromeContext = createContext<PanelChrome>({ editing: false });
export const usePanelChrome = () => useContext(PanelChromeContext);
