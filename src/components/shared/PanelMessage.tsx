import { cn } from "@/lib/utils";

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
