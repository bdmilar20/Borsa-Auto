import { type ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { useConsumeSearchParam } from "@/hooks/use-consume-search-param";
import { renderHook, waitFor } from "@/test/renderHook";

describe("useConsumeSearchParam", () => {
  it("consumes the matching search param and removes it from the URL", async () => {
    const onConsume = vi.fn();
    const wrap = (children: ReactNode) => (
      <MemoryRouter initialEntries={["/garage?add=porsche%2F911&tab=cars"]}>{children}</MemoryRouter>
    );

    const { result, unmount } = renderHook(() => {
      useConsumeSearchParam("add", onConsume);
      return useLocation().search;
    }, wrap);

    await waitFor(() => expect(onConsume).toHaveBeenCalledWith("porsche/911"));
    expect(onConsume).toHaveBeenCalledTimes(1);
    expect(result.current).toBe("?tab=cars");
    unmount();
  });

  it("does nothing when the param is absent", () => {
    const onConsume = vi.fn();
    const wrap = (children: ReactNode) => (
      <MemoryRouter initialEntries={["/garage"]}>{children}</MemoryRouter>
    );

    const { unmount } = renderHook(() => useConsumeSearchParam("add", onConsume), wrap);
    expect(onConsume).not.toHaveBeenCalled();
    unmount();
  });
});
