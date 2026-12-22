import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defined } from "@/test/defined";
import Login from "./Login";

const settings = vi.fn();
const auth = vi.hoisted(() => ({
  signInWithOAuth: vi.fn(),
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
vi.mock("@/lib/authProviders", async (load) => ({
  ...await load<typeof import("@/lib/authProviders")>(),
  useAuthSettings: () => ({ data: settings() }),
}));

const container = document.createElement("div");
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function renderLogin() {
  act(() => root.render(
    <MemoryRouter initialEntries={["/login?next=%2Fgarage"]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/garage" element="Garage" />
      </Routes>
    </MemoryRouter>,
  ));
}

async function submit(name: string, value: string) {
  const input = defined(container.querySelector<HTMLInputElement>(`input[name="${name}"]`));
  const setValue = defined(Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set);
  act(() => {
    setValue.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => { defined(input.form).requestSubmit(); });
}

it.each([undefined, { external: {} }])("offers email signup and code verification directly with settings %j", async (data) => {
  settings.mockReturnValue(data);
  auth.signInWithOtp.mockResolvedValue({ error: null });
  auth.verifyOtp.mockResolvedValue({ error: null });
  renderLogin();
  expect(container.textContent).not.toContain("Continue with");
  expect(container.querySelector('input[type="password"]')).toBeNull();
  const email = "driver@example.org";
  await submit("email", email);
  expect(auth.signInWithOtp).toHaveBeenCalledWith({ email, options: { shouldCreateUser: true } });
  await submit("code", "123456");
  expect(auth.verifyOtp).toHaveBeenCalledWith({ email, token: "123456", type: "email" });
  expect(container.textContent).toBe("Garage");
});

it("keeps enabled providers busy on OAuth success while the browser leaves", async () => {
  settings.mockReturnValue({ external: { google: true, github: false } });
  auth.signInWithOAuth.mockResolvedValue({ error: null });
  renderLogin();
  expect(container.querySelector("input")).toBeNull();
  expect(container.textContent).not.toContain("GitHub");
  const provider = defined(container.querySelector("button"));
  expect(provider.textContent).toContain("Google");
  await act(async () => { provider.click(); });
  expect(auth.signInWithOAuth).toHaveBeenCalledWith({
    provider: "google",
    options: { redirectTo: `${window.location.origin}/auth/callback?next=%2Fgarage` },
  });
  expect(provider.disabled).toBe(true);
});
