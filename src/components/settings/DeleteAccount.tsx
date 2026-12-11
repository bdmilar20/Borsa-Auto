import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Field, FormNote } from "@/components/auth/AuthShell";
import { supabase } from "@/integrations/supabase/client";
import { button } from "./settingsUi";

const DeleteAccount = () => {
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const destroy = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.rpc("delete_own_account");
    if (error) {
      setBusy(false);
      return setNote(error.message);
    }
    // The user row is gone server-side; drop the local tokens too.
    await supabase.auth.signOut({ scope: "local" });
    navigate("/login", { replace: true });
  };

  return (
    <form onSubmit={destroy} className="space-y-4">
      <Field
        label='Type "delete" to confirm'
        name="confirm"
        autoComplete="off"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
      />
      {note && <FormNote>{note}</FormNote>}
      <button
        type="submit"
        disabled={busy || confirm.trim().toLowerCase() !== "delete"}
        className={button}
      >
        Delete my account
      </button>
    </form>
  );
};

export default DeleteAccount;
