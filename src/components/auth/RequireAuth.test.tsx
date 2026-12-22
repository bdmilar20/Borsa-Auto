import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterAll, expect, it, onTestFinished, vi } from "vitest";
import RequireAuth from "./RequireAuth";

const { usePreferences, useMfaRequired } = vi.hoisted(() => {
  vi.stubEnv("VITE_DEV_AUTH_BYPASS", "0");
  return { usePreferences: vi.fn(), useMfaRequired: vi.fn<() => boolean | null>() };
});

vi.mock("@/lib/useAuth", () => ({ useAuth: () => ({ session: {}, loading: false }) }));
vi.mock("@/hooks/use-mfa-required", () => ({ useMfaRequired }));
vi.mock("@/lib/preferences", () => ({ usePreferences }));
vi.mock("./MfaChallenge", () => ({ default: () => "MFA challenge" }));

afterAll(() => { vi.unstubAllEnvs(); });

function setup() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  const root = createRoot(container);
  const render = () => act(() => root.render(
    <MemoryRouter>
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/" element="Dashboard" />
          <Route path="/welcome" element="Welcome" />
        </Route>
      </Routes>
    </MemoryRouter>
  ));

  onTestFinished(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  });
  return { container, render };
}

it("keeps the dashboard out of the DOM until MFA is verified with preferences already loaded", () => {
  const { container, render } = setup();
  usePreferences.mockReturnValue({
    isPending: false, isSuccess: true, failureCount: 0, preferences: { onboardedAt: "2026-01-01" },
  });

  useMfaRequired.mockReturnValue(null);
  render();
  expect(container).toBeEmptyDOMElement();

  useMfaRequired.mockReturnValue(true);
  render();
  expect(container).toHaveTextContent(/^MFA challenge$/);

  useMfaRequired.mockReturnValue(false);
  render();
  expect(container).toHaveTextContent(/^Dashboard$/);
});

it.each([
  { state: "new user", isPending: false, isSuccess: true, failureCount: 0, onboardedAt: null, expected: "Welcome" },
  { state: "returning user", isPending: false, isSuccess: true, failureCount: 0, onboardedAt: "2026-01-01", expected: "Dashboard" },
  { state: "retry after failure", isPending: true, isSuccess: false, failureCount: 1, onboardedAt: null, expected: "Dashboard" },
  { state: "failed read", isPending: false, isSuccess: false, failureCount: 3, onboardedAt: null, expected: "Dashboard" },
])("waits for the first preferences read then shows $expected for $state", ({ isPending, isSuccess, failureCount, onboardedAt, expected }) => {
  const { container, render } = setup();
  useMfaRequired.mockReturnValue(false);
  usePreferences.mockReturnValue({ isPending: true, isSuccess: false, failureCount: 0, preferences: {} });
  render();
  expect(container).toBeEmptyDOMElement();

  usePreferences.mockReturnValue({ isPending, isSuccess, failureCount, preferences: { onboardedAt } });
  render();
  expect(container).toHaveTextContent(expected);
});
