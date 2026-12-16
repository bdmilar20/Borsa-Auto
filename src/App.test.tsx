import { act } from "react";
import { createRoot } from "react-dom/client";
import { useQueryClient } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import App from "./App";

vi.mock("./components/auth/RequireAuth", () => ({ default: () => "Protected" }));
vi.mock("./pages/Dashboard", () => ({ default: () => "Dashboard" }));
vi.mock("./pages/Methodology", () => ({ default: () => "Methodology" }));
vi.mock("./pages/DataQuality", () => ({ default: () => "Data" }));
vi.mock("./pages/Research", () => ({ default: () => "Research" }));
vi.mock("./pages/ResearchBrief", () => ({ default: () => "Brief" }));

vi.mock("./pages/NotFound", () => ({ default: () => "Page not found" }));
vi.mock("./pages/Login", () => ({ default: () => "Login" }));
vi.mock("./pages/AuthCallback", () => ({ default: () => "Callback" }));

const defaults = vi.fn();

function QueryDefaults() {
  const client = useQueryClient();
  const { staleTime, gcTime, refetchOnWindowFocus } = client.getDefaultOptions().queries ?? {};
  defaults({ staleTime, gcTime, refetchOnWindowFocus });
  return null;
}

vi.mock("./lib/auth", () => ({
  AuthProvider: ({ children }: React.PropsWithChildren) => <><QueryDefaults />{children}</>,
}));

afterEach(() => {
  defaults.mockClear();
  window.history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
});

it.each([
  ["/login", "Login"],
  ["/auth/callback", "Callback"],
  ["/methodology", "Methodology"],
  ["/data", "Data"],
  ["/research", "Research"],
  ["/research/market/latest", "Brief"],
  ["/research/market", "Page not found"],
  ["/missing", "Page not found"],
  ["/", "Protected"],
  ["/garage", "Protected"],
  ["/auctions", "Protected"],
  ["/settings", "Protected"],
  ["/welcome", "Protected"],
  ["/brand/Honda", "Protected"],
  ["/car/Honda/nsx", "Protected"],
  ["/dashboard", "Protected"],
])("renders %s with the expected auth boundary", async (path, expected) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.history.replaceState(null, "", path);
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    await act(async () => { root.render(<App />); });
    expect(defaults).toHaveBeenCalledWith({
      staleTime: 5 * 60_000, gcTime: 30 * 60_000, refetchOnWindowFocus: false,
    });
    expect(container.textContent).toContain(expected);
  } finally {
    act(() => root.unmount());
  }
});
