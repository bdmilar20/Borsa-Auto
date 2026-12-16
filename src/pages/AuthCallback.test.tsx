import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { AuthContext } from "@/lib/useAuth";
import AuthCallback from "./AuthCallback";

function Destination() {
  const { pathname, search } = useLocation();
  return pathname + search;
}

afterEach(() => { vi.unstubAllGlobals(); });

it.each([
  ["?error=denied&code=abc", true, "/login?error_description=denied"],
  ["", true, "Signing you in…"],
  ["", false, "/login"],
  ["?code=abc", false, "Signing you in…"],
] as const)("handles a sessionless callback %s while loading is %s", (query, loading, expected) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    act(() => root.render(
      <AuthContext.Provider value={{ session: null, loading }}>
        <MemoryRouter initialEntries={[`/auth/callback${query}`]}>
          <Routes>
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="*" element={<Destination />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    ));
    expect(container.textContent).toBe(expected);
  } finally {
    act(() => root.unmount());
  }
});
