import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useSize } from "@/hooks/use-size";
import { renderHook } from "@/test/renderHook";

describe("useSize", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("measures initial element size, updates on ResizeObserver, and disconnects on unmount", () => {
    let callback: ResizeObserverCallback | null = null;
    const observe = vi.fn();
    const disconnect = vi.fn();

    class FakeResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        callback = cb;
      }
      observe = observe;
      unobserve = vi.fn();
      disconnect = disconnect;
    }

    vi.stubGlobal("ResizeObserver", FakeResizeObserver);

    const { result, unmount } = renderHook(() => useSize<HTMLDivElement>());
    expect(result.current[1]).toEqual({ w: 0, h: 0 });

    const el = document.createElement("div");
    let width = 320;
    let height = 180;
    Object.defineProperty(el, "clientWidth", { get: () => width });
    Object.defineProperty(el, "clientHeight", { get: () => height });

    act(() => {
      result.current[0](el);
    });
    expect(observe).toHaveBeenCalledWith(el);
    expect(result.current[1]).toEqual({ w: 320, h: 180 });

    width = 640;
    height = 240;
    act(() => {
      callback?.([], {} as ResizeObserver);
    });
    expect(result.current[1]).toEqual({ w: 640, h: 240 });

    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
