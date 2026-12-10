import { createContext, useContext, type PointerEvent, type ReactNode } from "react";

/**
 * How a dashboard panel is framed.
 *
 * `grid`: a cell of the tiling grid with a fixed height. The panel fills it,
 * its body scrolls when content runs long, and charts stretch to the space.
 * `flow`: one column on a narrow screen, every panel at its natural height.
 */
export type PanelFrame = "grid" | "flow";

export const PanelFrameContext = createContext<PanelFrame>("flow");
export const usePanelFrame = () => useContext(PanelFrameContext);

/** What the grid adds to a panel's header while the layout is being edited. */
export interface PanelChrome {
  editing: boolean;
  /** The keyboard-focusable grip, rendered before the title. */
  handle?: ReactNode;
  /** Starts a drag from anywhere on the header that is not a control. */
  onHeaderPointerDown?: (event: PointerEvent<HTMLElement>) => void;
}

export const PanelChromeContext = createContext<PanelChrome>({ editing: false });
export const usePanelChrome = () => useContext(PanelChromeContext);
