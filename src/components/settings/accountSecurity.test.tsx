import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, onTestFinished, vi } from "vitest";
import { queryKeys } from "@/lib/queryKeys";
import { waitFor } from "@/test/renderHook";
import { defined } from "@/test/defined";
import DeleteAccount from "./DeleteAccount";
import Sessions from "./Sessions";
import SignInMethods from "./SignInMethods";
import TwoFactor from "./TwoFactor";

const { navigate, rpc, signOut, unenroll, enroll, listFactors, getUserIdentities } = vi.hoisted(() => ({
  navigate: vi.fn(),
  rpc: vi.fn(),
  signOut: vi.fn(),
  unenroll: vi.fn(),
  enroll: vi.fn(),
  listFactors: vi.fn(),
  getUserIdentities: vi.fn(),
}));

vi.mock("react-router-dom", () => ({ useNavigate: () => navigate }));
vi.mock("@/lib/useAuth", () => ({ useAuth: () => ({ session: { user: { id: "u1" } } }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc, auth: { signOut, getUserIdentities, mfa: { unenroll, enroll, listFactors } } },
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  onTestFinished(() => { vi.unstubAllGlobals(); });
});

function render(element: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  act(() => root.render(element));
  onTestFinished(() => { act(() => root.unmount()); container.remove(); });
  return container;
}

it("keeps the user on settings and allows retry when global sign-out fails", async () => {
  signOut.mockResolvedValue({ error: { message: "Revocation failed" } });
  const page = render(<QueryClientProvider client={new QueryClient()}><Sessions /></QueryClientProvider>);
  const button = defined(page.querySelector("button"));
  await act(async () => button.click());

  expect(signOut).toHaveBeenCalledWith({ scope: "global" });
  expect(navigate).not.toHaveBeenCalled();
  expect(page.textContent).toContain("Revocation failed");
  expect(button.disabled).toBe(false);
});

it("requests local token removal only after account deletion succeeds", async () => {
  rpc.mockResolvedValueOnce({ error: { message: "Deletion failed" } }).mockResolvedValueOnce({ error: null });
  signOut.mockResolvedValue({ error: null });
  const form = defined(render(<DeleteAccount />).querySelector("form"));
  const input = defined(form.querySelector("input"));
  act(() => {
    defined(Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set).call(input, "delete");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const submit = defined(form.querySelector("button"));
  await act(async () => submit.click());
  expect(rpc).toHaveBeenCalledWith("delete_own_account");
  expect(signOut).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();

  let finishSignOut = (_: { error: null }) => {};
  signOut.mockReturnValueOnce(new Promise(resolve => { finishSignOut = resolve; }));
  await act(async () => submit.click());
  expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(navigate).not.toHaveBeenCalled();

  await act(async () => finishSignOut({ error: null }));
  expect(navigate).toHaveBeenCalledWith("/login", { replace: true });
});

it("clears all known unverified factors before starting TOTP enrollment", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(queryKeys.mfaFactors("u1"), {
    all: [
      { id: "old", status: "unverified" },
      { id: "phone", status: "verified" },
      { id: "abandoned", status: "unverified" },
    ],
    totp: [],
  });
  const finishCleanup: (() => void)[] = [];
  unenroll.mockImplementation(() => new Promise((resolve) => {
    finishCleanup.push(() => resolve({ error: null }));
  }));
  enroll.mockResolvedValue({ data: { id: "new", totp: { qr_code: "qr", secret: "key" } }, error: null });
  const page = render(<QueryClientProvider client={client}><TwoFactor /></QueryClientProvider>);
  await act(async () => defined(page.querySelector("button")).click());

  expect(enroll).not.toHaveBeenCalled();
  await act(async () => defined(finishCleanup[0])());
  expect(enroll).not.toHaveBeenCalled();
  await act(async () => defined(finishCleanup[1])());

  expect(unenroll.mock.calls).toEqual([[{ factorId: "old" }], [{ factorId: "abandoned" }]]);
  expect(enroll).toHaveBeenCalledTimes(1);
  expect(enroll).toHaveBeenCalledWith(expect.objectContaining({ factorType: "totp" }));
});

it("does not call two-factor off or a method unconnected when the account fails to load", async () => {
  listFactors.mockResolvedValue({ error: new Error("down") });
  getUserIdentities.mockResolvedValue({ error: new Error("down") });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(queryKeys.authSettings(), { external: { google: true } });
  const page = render(<QueryClientProvider client={client}><TwoFactor /><SignInMethods /></QueryClientProvider>);
  await waitFor(() => expect(client.isFetching()).toBe(0));
  await waitFor(() => expect(page).toHaveTextContent("Your sign-in methods are unavailable right now."));
  expect(page).toHaveTextContent("Authenticator appUnavailable right now");
  expect(page).not.toHaveTextContent("Connect");
  expect(page).not.toHaveTextContent("Set up");
});

it("shows both sections loading, with nothing to set up or connect, until the account is read", () => {
  listFactors.mockReturnValue(new Promise(() => {}));
  getUserIdentities.mockReturnValue(new Promise(() => {}));
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(queryKeys.authSettings(), { external: { google: true } });
  const page = render(<QueryClientProvider client={client}><TwoFactor /><SignInMethods /></QueryClientProvider>);
  expect(page.querySelectorAll('[aria-busy="true"]')).toHaveLength(2);
  expect(page).not.toHaveTextContent("Off");
  expect(page.querySelectorAll("button")).toHaveLength(0);
});
