import { cn } from "@/lib/utils";

/**
 * Loading, empty and error states for panels backed by live data.
 *
 * One quiet sentence in the space the panel would occupy. Panels never fall
 * back to placeholder numbers: a missing figure says so.
 */
const PanelMessage = ({
  children,
  className,
  busy = false,
}: {
  children: React.ReactNode;
  className?: string;
  busy?: boolean;
}) => (
  <p
    role="status"
    aria-busy={busy || undefined}
    className={cn(
      "rounded-xl border border-dashed border-border px-4 py-8 text-center text-xs text-muted-foreground",
      busy && "animate-pulse motion-reduce:animate-none",
      className,
    )}
  >
    {children}
  </p>
);

export default PanelMessage;
