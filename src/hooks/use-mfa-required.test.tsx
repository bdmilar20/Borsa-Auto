import type { Session, User } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@/test/renderHook";

const getAssurance = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      mfa: {
        getAuthenticatorAssuranceLevel: () => getAssurance(),
      },
    },
  },
}));

vi.mock("@/lib/reportError", () => ({
  reportError: vi.fn(),
}));

import { useMfaRequired } from "@/hooks/use-mfa-required";

const fakeSession: Session = {
  access_token: "test",
  refresh_token: "test",
  expires_in: 3600,
  expires_at: 4102444800,
  token_type: "bearer",
  user: {
    id: "u1",
    aud: "authenticated",
    role: "authenticated",
    email: "u1@example.com",
    app_metadata: {},
    user_metadata: {},
    identities: [],
    created_at: "2026-01-01T00:00:00Z",
  } satisfies User,
};

describe("useMfaRequired", () => {
  beforeEach(() => {
    getAssurance.mockReset();
  });

  it("stays null without a session", () => {
    const { result, unmount } = renderHook(() => useMfaRequired(null));
    expect(result.current).toBeNull();
    expect(getAssurance).not.toHaveBeenCalled();
    unmount();
  });

  it("returns true when nextLevel is aal2 and currentLevel is not", async () => {
    getAssurance.mockResolvedValue({ data: { currentLevel: "aal1", nextLevel: "aal2" } });
    const { result, unmount } = renderHook(() => useMfaRequired(fakeSession));
    await waitFor(() => expect(result.current).toBe(true));
    unmount();
  });

  it("returns false when already aal2 or when check rejects", async () => {
    getAssurance.mockResolvedValue({ data: { currentLevel: "aal2", nextLevel: "aal2" } });
    const satisfied = renderHook(() => useMfaRequired(fakeSession));
    await waitFor(() => expect(satisfied.result.current).toBe(false));
    satisfied.unmount();

    getAssurance.mockRejectedValue(new Error("network"));
    const failed = renderHook(() => useMfaRequired(fakeSession));
    await waitFor(() => expect(failed.result.current).toBe(false));
    failed.unmount();
  });
});
