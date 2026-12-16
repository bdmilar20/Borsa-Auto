import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNow } from "@/hooks/use-now";
import { renderHook } from "@/test/renderHook";

describe("useNow", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("updates on the requested interval and stops on unmount", () => {
    const start = Date.now();
    const { result, unmount } = renderHook(() => useNow(1000));
    expect(result.current).toBe(start);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current).toBe(start + 1000);

    unmount();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(result.current).toBe(start + 1000);
  });
});
