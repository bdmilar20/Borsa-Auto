import { useEffect, useRef, useState } from "react";
import { matchMutation, useQueryClient, type Mutation, type QueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { queryKeys } from "@/lib/queryKeys";
import { holdSaves } from "@/lib/saveGate";
import { after } from "@/lib/timers";
import { useAuth } from "@/lib/useAuth";

type SaveResult = "saved" | "warn" | "cancelled";

const signingOut = new WeakSet<QueryClient>();

export function useSignOut(scope?: "global") {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const userId = useAuth().session?.user.id;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const cancelWait = useRef<() => void>();

  useEffect(() => {
    setConfirm(false);
    return () => cancelWait.current?.();
  }, [userId]);

  const keys = [queryKeys.preferences(userId), queryKeys.garage(userId), queryKeys.watchlists(userId)];
  const predicate = (mutation: Mutation) =>
    keys.some((mutationKey) => matchMutation({ mutationKey, exact: true }, mutation));

  const waitForSaves = () => {
    if (!qc.isMutating({ predicate })) return;

    return new Promise<SaveResult>((resolve) => {
      const done = (result: SaveResult) => {
        unsubscribe();
        stopTimer();
        cancelWait.current = undefined;
        resolve(result);
      };
      const stopTimer = after(5000, () => done("warn"));
      const unsubscribe = qc.getMutationCache().subscribe((event) => {
        if (event.type !== "updated" || !predicate(event.mutation)) return;
        if (event.action.type === "error") done("warn");
        if (event.action.type === "success" && !qc.isMutating({ predicate })) done("saved");
      });
      cancelWait.current = () => done("cancelled");
    });
  };

  const request = async (force: boolean) => {
    if (signingOut.has(qc)) return;
    signingOut.add(qc);
    setBusy(true);
    setNote(null);
    try {
      const pending = !force && waitForSaves();
      if (pending) {
        const result = await pending;
        if (result === "cancelled") return;
        if (result === "warn") return setConfirm(true);
      }
      const { error } = await holdSaves(() => (scope ? supabase.auth.signOut({ scope }) : supabase.auth.signOut()));
      if (error) return setNote(error.message);
      const cache = qc.getMutationCache();
      for (const mutation of cache.findAll({ predicate, status: "pending" })) cache.remove(mutation);
      navigate("/login", { replace: true });
    } catch (error) {
      setNote(error instanceof Error ? error.message : String(error));
    } finally {
      signingOut.delete(qc);
      setBusy(false);
    }
  };

  const dialog = (
    <AlertDialog open={confirm} onOpenChange={setConfirm}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Some changes aren't saved</AlertDialogTitle>
          <AlertDialogDescription>Signing out now will lose them.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Stay signed in</AlertDialogCancel>
          <AlertDialogAction onClick={() => request(true)}>Sign out anyway</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { signOut: () => request(false), busy, note, dialog };
}
