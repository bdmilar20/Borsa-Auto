import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useReveal } from "@/hooks/use-reveal";

describe("useReveal", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reveals immediately when reduced motion is preferred", () => {
    const matchMedia = vi.fn(() => ({
      matches: true,
      media: "(prefers-reduced-motion: reduce)",
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    vi.stubGlobal("matchMedia", matchMedia);

    let latest = false;
    function Probe() {
      const { ref, visible } = useReveal<HTMLDivElement>();
      latest = visible;
      return createElement("div", { ref });
    }

    const container = document.createElement("div");
    const root = createRoot(container);
    act(() => root.render(createElement(Probe)));
    expect(latest).toBe(true);
    act(() => root.unmount());
  });

  it("reveals once when IntersectionObserver reports intersection and disconnects", () => {
    let observerCallback: IntersectionObserverCallback | null = null;
    const observe = vi.fn();
    const disconnect = vi.fn();

    class FakeIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb;
      }
      observe = observe;
      unobserve = vi.fn();
      disconnect = disconnect;
      takeRecords = () => [];
      root = null;
      rootMargin = "";
      thresholds = [];
    }

    vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);

    let latest = false;
    function Probe() {
      const { ref, visible } = useReveal<HTMLDivElement>();
      latest = visible;
      return createElement("div", { ref });
    }

    const container = document.createElement("div");
    const root = createRoot(container);
    act(() => root.render(createElement(Probe)));
    expect(observe).toHaveBeenCalledTimes(1);
    expect(latest).toBe(false);

    act(() => {
      observerCallback?.(
        [{ isIntersecting: false } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });
    expect(latest).toBe(false);

    act(() => {
      observerCallback?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });
    expect(latest).toBe(true);
    expect(disconnect).toHaveBeenCalledTimes(1);

    act(() => root.unmount());
  });
});
