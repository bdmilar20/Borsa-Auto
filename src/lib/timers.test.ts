import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { after, eachFrame, every, nextFrame, sleep, whenIdle } from "@/lib/timers";

describe("timers", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("after runs once after the delay and can be cancelled", () => {
    const fn = vi.fn();
    after(250, fn);

    vi.advanceTimersByTime(249);
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);

    const cancelled = vi.fn();
    const cancel = after(100, cancelled);
    cancel();
    vi.advanceTimersByTime(500);
    expect(cancelled).not.toHaveBeenCalled();
  });

  it("every repeats on the interval and stops when cancelled", () => {
    const fn = vi.fn();
    const cancel = every(100, fn);

    vi.advanceTimersByTime(350);
    expect(fn).toHaveBeenCalledTimes(3);

    cancel();
    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("nextFrame runs on the next animation frame and can be cancelled", () => {
    const fn = vi.fn();
    nextFrame(fn);

    vi.advanceTimersToNextFrame();
    expect(fn).toHaveBeenCalledTimes(1);

    vi.advanceTimersToNextFrame();
    expect(fn).toHaveBeenCalledTimes(1);

    const cancelled = vi.fn();
    const cancel = nextFrame(cancelled);
    cancel();
    vi.advanceTimersToNextFrame();
    expect(cancelled).not.toHaveBeenCalled();
  });

  it("eachFrame runs every frame until cancelled", () => {
    const fn = vi.fn();
    const cancel = eachFrame(fn);

    vi.advanceTimersToNextFrame();
    vi.advanceTimersToNextFrame();
    vi.advanceTimersToNextFrame();
    expect(fn).toHaveBeenCalledTimes(3);

    cancel();
    vi.advanceTimersToNextFrame();
    vi.advanceTimersToNextFrame();
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("eachFrame does not re-arm if cancelled from inside the callback", () => {
    let cancel = () => {};
    const fn = vi.fn(() => {
      cancel();
    });
    cancel = eachFrame(fn);

    vi.advanceTimersToNextFrame();
    vi.advanceTimersToNextFrame();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("whenIdle uses requestIdleCallback when available and cancels via cancelIdleCallback", () => {
    const callbacks: Array<(deadline: IdleDeadline) => void> = [];
    const requestIdle = vi.fn((cb: (deadline: IdleDeadline) => void) => {
      callbacks.push(cb);
      return 42;
    });
    const cancelIdle = vi.fn();
    vi.stubGlobal("requestIdleCallback", requestIdle);
    vi.stubGlobal("cancelIdleCallback", cancelIdle);

    const fn = vi.fn();
    const cancel = whenIdle(fn, 1500);
    expect(requestIdle).toHaveBeenCalledTimes(1);
    expect(fn).not.toHaveBeenCalled();

    callbacks[0]({ didTimeout: false, timeRemaining: () => 50 });
    expect(fn).toHaveBeenCalledTimes(1);

    const cancelledFn = vi.fn();
    const cancelSecond = whenIdle(cancelledFn, 1500);
    cancelSecond();
    expect(cancelIdle).toHaveBeenCalledWith(42);
    expect(cancel).toBeTypeOf("function");
  });

  it("whenIdle falls back to setTimeout when requestIdleCallback is unavailable and can be cancelled", () => {
    vi.stubGlobal("requestIdleCallback", undefined);

    const fn = vi.fn();
    whenIdle(fn, 1500);

    vi.advanceTimersByTime(1499);
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);

    const cancelled = vi.fn();
    const cancel = whenIdle(cancelled, 500);
    cancel();
    vi.advanceTimersByTime(1000);
    expect(cancelled).not.toHaveBeenCalled();
  });

  it("sleep resolves after the requested delay", async () => {
    let resolved = false;
    const pending = sleep(200).then(() => {
      resolved = true;
    });

    await vi.advanceTimersByTimeAsync(199);
    expect(resolved).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(resolved).toBe(true);
  });
});
