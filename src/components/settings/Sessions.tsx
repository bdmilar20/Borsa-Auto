import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FormNote } from "@/components/auth/AuthShell";
import { supabase } from "@/integrations/supabase/client";
import { button } from "./settingsUi";

const Sessions = () => {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  // Only leave the page once the server has revoked every session; otherwise
  // the user would be told they are signed out everywhere when they are not.
  const signOutEverywhere = async () => {
    setBusy(true);
    setNote(null);
    const { error } = await supabase.auth.signOut({ scope: "global" });
    if (error) {
      setBusy(false);
      return setNote(error.message);
    }
    navigate("/login", { replace: true });
  };

  return (
    <div className="space-y-4">
      <button
        type="button"
        disabled={busy}
        onClick={signOutEverywhere}
        className={button}
      >
        Sign out of all devices
      </button>
      {note && <FormNote>{note}</FormNote>}
    </div>
  );
};

export default Sessions;
