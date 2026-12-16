import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { useWindowEvent } from "@/hooks/use-window-event";
import { renderHook } from "@/test/renderHook";

describe("useWindowEvent", () => {
  it("invokes the latest handler and removes listener on unmount", () => {
    const first = vi.fn();
    const second = vi.fn();
    const container = document.createElement("div");
    const root = createRoot(container);

    function Probe({ handler, enabled }: { handler: (e: KeyboardEvent) => void; enabled?: boolean }) {
      useWindowEvent("keydown", handler, { enabled });
      return null;
    }

    act(() => root.render(createElement(Probe, { handler: first, enabled: true })));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(first).toHaveBeenCalledTimes(1);

    act(() => root.render(createElement(Probe, { handler: second, enabled: true })));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);

    act(() => root.render(createElement(Probe, { handler: second, enabled: false })));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(second).toHaveBeenCalledTimes(1);

    act(() => root.unmount());
  });

  it("supports capture option and cleans up on unmount", () => {
    const handler = vi.fn();
    const { unmount } = renderHook(() => useWindowEvent("keydown", handler, { capture: true }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "k" }));
    expect(handler).toHaveBeenCalledTimes(1);

    unmount();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "k" }));
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
