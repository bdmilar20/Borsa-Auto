import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { useScrolled } from "@/hooks/use-scrolled";
import { renderHook } from "@/test/renderHook";

describe("useScrolled", () => {
  afterEach(() => {
    Object.defineProperty(window, "scrollY", { value: 0, writable: true, configurable: true });
  });

  it("tracks whether window.scrollY exceeds threshold", () => {
    Object.defineProperty(window, "scrollY", { value: 0, writable: true, configurable: true });
    const { result, unmount } = renderHook(() => useScrolled(8));
    expect(result.current).toBe(false);

    act(() => {
      Object.defineProperty(window, "scrollY", { value: 9, writable: true, configurable: true });
      window.dispatchEvent(new Event("scroll"));
    });
    expect(result.current).toBe(true);

    act(() => {
      Object.defineProperty(window, "scrollY", { value: 8, writable: true, configurable: true });
      window.dispatchEvent(new Event("scroll"));
    });
    expect(result.current).toBe(false);

    unmount();
  });
});
