import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterAll, expect, it, vi } from "vitest";
import RequireAuth from "./RequireAuth";

vi.hoisted(() => vi.stubEnv("VITE_DEV_AUTH_BYPASS", "0"));
afterAll(() => { vi.unstubAllEnvs(); });

const auth = vi.fn();
const prefs = vi.fn();
const mfa = vi.fn();
vi.mock("@/lib/useAuth", () => ({ useAuth: () => auth() }));
vi.mock("@/lib/preferences", () => ({ usePreferences: () => prefs() }));
vi.mock("@/hooks/use-mfa-required", () => ({ useMfaRequired: () => mfa() }));
vi.mock("./MfaChallenge", () => ({ default: () => "Challenge" }));

function Destination() {
  const { pathname, search } = useLocation();
  return pathname + search;
}

it.each([
  [false, false, "/login?next=%2Fgarage%3Ftab%3Dcars"],
  [true, true, "Challenge"],
  [true, null, ""],
  [true, false, "/garage?tab=cars"],
] as const)("holds redirects until session resolution, then gates signed-in=%s MFA=%s", (signedIn, challenge, expected) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  const render = () => act(() => root.render(
    <MemoryRouter initialEntries={["/garage?tab=cars"]}>
      <Routes>
        <Route path="/login" element={<Destination />} />
        <Route element={<RequireAuth />}>
          <Route path="/garage" element={<Destination />} />
          <Route path="/welcome" element={<Destination />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  ));
  try {
    prefs.mockReturnValue({ isSuccess: true, preferences: { onboardedAt: "2026-11-01" } });
    mfa.mockReturnValue(challenge);
    auth.mockReturnValue({ loading: true, session: null });
    render();
    expect(host.textContent).toBe("");
    auth.mockReturnValue({ loading: false, session: signedIn ? { user: { id: "driver" } } : null });
    render();
    expect(host.textContent).toBe(expected);
    if (signedIn && challenge === false) {
      prefs.mockReturnValue({ isSuccess: true, preferences: { onboardedAt: null } });
      render();
      expect(host.textContent).toBe("/welcome");
    }
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
