import type { Session } from "@supabase/supabase-js";
import { AuthProvider } from "@/lib/auth";
import { defined } from "@/test/defined";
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

const unsubscribe = vi.fn();
const subscribe = vi.fn((_listener: (event: string, session: Session | null) => void) => ({
  data: { subscription: { unsubscribe } },
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { onAuthStateChange: (listener: Parameters<typeof subscribe>[0]) => subscribe(listener) } },
}));

const session: Session = {
  access_token: "access",
  refresh_token: "refresh",
  expires_in: 3600,
  token_type: "bearer",
  user: { id: "user", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01" },
};

it.each([
  ["/garage?tab=cars", "/garage?tab=cars"],
  ["//example.org", "/dashboard"],
])("waits for Supabase to supply the session before following next=%s", (next, expected) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  subscribe.mockClear();
  unsubscribe.mockClear();
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    act(() => root.render(
      <AuthProvider>
        <MemoryRouter initialEntries={[`/auth/callback?code=abc&next=${encodeURIComponent(next)}`]}>
          <Routes>
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="*" element={<Destination />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    ));
    const [notify] = defined(subscribe.mock.calls[0]);
    act(() => notify("INITIAL_SESSION", null));
    expect(container.textContent).toBe("Signing you in…");
    act(() => notify("SIGNED_IN", session));
    expect(container.textContent).toBe(expected);
    expect(subscribe).toHaveBeenCalledTimes(1);
  } finally {
    act(() => root.unmount());
  }
  expect(unsubscribe).toHaveBeenCalledTimes(1);
});
