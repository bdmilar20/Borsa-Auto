import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { defined } from "@/test/defined";
import DeleteAccount from "./DeleteAccount";

const { rpc, signOut } = vi.hoisted(() => ({ rpc: vi.fn(), signOut: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc, auth: { signOut } } }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("waits for deletion of the caller before clearing local tokens and returning to login", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let deleted: () => void;
  let signedOut: () => void;
  rpc.mockReturnValue(new Promise<void>((resolve) => { deleted = resolve; }).then(() => ({ error: null })));
  signOut.mockReturnValue(new Promise<void>((resolve) => { signedOut = resolve; }));

  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    act(() => root.render(
      <MemoryRouter initialEntries={["/settings"]}>
        <Routes>
          <Route path="/settings" element={<DeleteAccount />} />
          <Route path="/login" element="Login" />
        </Routes>
      </MemoryRouter>,
    ));
    const button = defined(container.querySelector("button"));
    expect(button.disabled).toBe(true);
    const input = defined(container.querySelector("input"));
    const setValue = defined(Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set);
    act(() => {
      setValue.call(input, "delete");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => button.click());
    expect(rpc).toHaveBeenCalledWith("delete_own_account");
    expect(signOut).not.toHaveBeenCalled();
    await act(async () => { deleted(); });
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(container.contains(button)).toBe(true);
    await act(async () => { signedOut(); });
    expect(container.textContent).toBe("Login");
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});
