import { useCallback, useEffect, useRef, useState } from "react";
import { reportError } from "@/lib/reportError";
import { nextFrame, whenIdle } from "@/lib/timers";

export type PaletteComponent = (typeof import("@/components/command/CommandPalette"))["default"];

let palette: Promise<PaletteComponent> | null = null;
const loadPalette = () =>
  (palette ??= import("@/components/command/CommandPalette").then(
    (module) => module.default,
    (error) => {
      palette = null;
      throw error;
    },
  ));

export function useCommandPalette(prefetchModels: () => void) {
  const [searchOpen, setSearchOpen] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const searchOpenRef = useRef(false);
  searchOpenRef.current = searchOpen;

  const [Palette, setPalette] = useState<PaletteComponent | null>(null);
  const paletteRef = useRef<PaletteComponent | null>(null);
  paletteRef.current = Palette;

  const loading = useRef(false);
  const cancelOpenFrame = useRef<(() => void) | null>(null);
  const liveRef = useRef(true);

  useEffect(() => {
    liveRef.current = true;
    const cancelIdle = whenIdle(
      () =>
        loadPalette().then(
          (component) => liveRef.current && setPalette(() => component),
          (error) => reportError("command-palette.preload", error),
        ),
      1500,
    );
    return () => {
      liveRef.current = false;
      cancelIdle();
      cancelOpenFrame.current?.();
    };
  }, []);

  const openSearch = useCallback(
    (from: HTMLElement | null) => {
      returnFocus.current = from;
      prefetchModels();
      if (paletteRef.current) return setSearchOpen(true);
      if (loading.current) return;
      loading.current = true;
      loadPalette()
        .then((component) => {
          if (!liveRef.current) return;
          setPalette(() => component);
          cancelOpenFrame.current?.();
          cancelOpenFrame.current = nextFrame(() => {
            cancelOpenFrame.current = null;
            setSearchOpen(true);
          });
        })
        .catch((error) => reportError("command-palette.open", error))
        .finally(() => {
          loading.current = false;
        });
    },
    [prefetchModels],
  );

  const toggleSearch = useCallback(
    (from: HTMLElement | null) => {
      if (loading.current) return;
      if (searchOpenRef.current) setSearchOpen(false);
      else openSearch(from);
    },
    [openSearch],
  );

  return {
    Palette,
    searchOpen,
    setSearchOpen,
    openSearch,
    toggleSearch,
    returnFocus,
  };
}
