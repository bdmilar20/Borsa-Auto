import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { reportError } from "@/lib/reportError";

export function useMfaRequired(session: Session | null): boolean | null {
  const [needsMfa, setNeedsMfa] = useState<boolean | null>(null);

  useEffect(() => {
    if (!session) return;
    let live = true;
    supabase.auth.mfa
      .getAuthenticatorAssuranceLevel()
      .then(
        ({ data }) =>
          live &&
          setNeedsMfa(
            data?.nextLevel === "aal2" && data.currentLevel !== "aal2",
          ),
      )
      .catch((error) => {
        reportError("auth.mfa-level", error);
        if (live) setNeedsMfa(false);
      });
    return () => {
      live = false;
    };
  }, [session]);

  return needsMfa;
}
