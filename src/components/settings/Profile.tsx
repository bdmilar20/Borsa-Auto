import { useState, type FormEvent } from "react";
import { Field, FormNote } from "@/components/auth/AuthShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/useAuth";
import { solidButton } from "./settingsUi";

const Profile = () => {
  const { session } = useAuth();
  if (!session) throw new Error("Profile requires an authenticated session");
  const user = session.user;
  const meta = user.user_metadata ?? {};
  const [name, setName] = useState<string>(meta.full_name ?? meta.name ?? "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const avatar: string | undefined = meta.avatar_url ?? meta.picture;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({
      data: { full_name: name.trim() },
    });
    setBusy(false);
    setNote(error ? error.message : "Saved.");
  };

  return (
    <form onSubmit={save} className="space-y-5">
      <div className="flex items-center gap-4">
        {avatar ? (
          <img
            src={avatar}
            alt=""
            referrerPolicy="no-referrer"
            className="h-14 w-14 border border-border object-cover"
          />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center border border-border font-mono text-lg text-muted-foreground">
            {(name || user.email || "?").charAt(0).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm text-foreground">
            {name || "No name set"}
          </p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
        </div>
      </div>
      <Field
        label="Name"
        name="name"
        autoComplete="name"
        maxLength={80}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      {note && <FormNote>{note}</FormNote>}
      <button type="submit" disabled={busy} className={solidButton}>
        {busy ? "Saving…" : "Save"}
      </button>
    </form>
  );
};

export default Profile;
