import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTimeout } from "@/hooks/use-timeout";
import { renderHook } from "@/test/renderHook";

describe("useTimeout", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs the scheduled callback once after the delay", () => {
    const fn = vi.fn();
    const { result, unmount } = renderHook(() => useTimeout());
    result.current.schedule(2000, fn);

    vi.advanceTimersByTime(1999);
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("cancels the previous timer when rescheduled or cancelled manually", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { result, unmount } = renderHook(() => useTimeout());

    result.current.schedule(1000, first);
    vi.advanceTimersByTime(500);
    result.current.schedule(1000, second);
    vi.advanceTimersByTime(600);
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();

    vi.advanceTimersByTime(400);
    expect(second).toHaveBeenCalledTimes(1);

    const third = vi.fn();
    result.current.schedule(500, third);
    result.current.cancel();
    vi.advanceTimersByTime(1000);
    expect(third).not.toHaveBeenCalled();
    unmount();
  });

  it("cancels pending timer on unmount", () => {
    const fn = vi.fn();
    const { result, unmount } = renderHook(() => useTimeout());
    result.current.schedule(500, fn);
    unmount();
    vi.advanceTimersByTime(1000);
    expect(fn).not.toHaveBeenCalled();
  });
});
