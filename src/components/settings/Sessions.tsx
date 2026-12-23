import { FormNote } from "@/components/auth/AuthShell";
import { useSignOut } from "@/hooks/use-sign-out";
import { button } from "./settingsUi";

const Sessions = () => {
  const { signOut, busy, note, dialog } = useSignOut("global");

  return (
    <div className="space-y-4">
      <button
        type="button"
        disabled={busy}
        onClick={signOut}
        className={button}
      >
        Sign out of all devices
      </button>
      {note && <FormNote>{note}</FormNote>}
      {dialog}
    </div>
  );
};

export default Sessions;
