import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePersistentState } from "@/hooks/use-persistent-state";
import { renderHook } from "@/test/renderHook";

class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
}

describe("usePersistentState", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", new MemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses initial value when storage is empty and skips writing on mount", () => {
    const { result } = renderHook(() => usePersistentState("k1", "default"));
    expect(result.current[0]).toBe("default");
    expect(window.localStorage.getItem("k1")).toBeNull();
  });

  it("hydrates from localStorage and falls back on malformed JSON", () => {
    window.localStorage.setItem("k2", JSON.stringify({ sort: "price" }));
    const good = renderHook(() => usePersistentState("k2", { sort: "name" }));
    expect(good.result.current[0]).toEqual({ sort: "price" });
    good.unmount();

    window.localStorage.setItem("k3", "{bad-json");
    const bad = renderHook(() => usePersistentState("k3", "fallback"));
    expect(bad.result.current[0]).toBe("fallback");
    bad.unmount();
  });

  it("persists state updates to localStorage", () => {
    const { result, unmount } = renderHook(() => usePersistentState("k4", 1));
    act(() => {
      result.current[1](42);
    });
    expect(result.current[0]).toBe(42);
    expect(window.localStorage.getItem("k4")).toBe("42");
    unmount();
  });
});
