import type { ReactNode } from "react";
import SectionLabel from "@/components/shared/SectionLabel";
import { usePanelChrome, usePanelFrame } from "@/components/dashboard/panelFrame";
import { cn } from "@/lib/utils";

interface PanelProps {
  id: string;
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  titleAdornment?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

const Panel = ({ id, title, meta, actions, titleAdornment, className, bodyClassName, children }: PanelProps) => {
  const frame = usePanelFrame();
  const chrome = usePanelChrome();
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "flex min-w-0 flex-col border border-border bg-background",
        frame === "grid" && "h-full",
        chrome.editing && "border-border-hover",
        className,
      )}
    >
      <header
        onPointerDown={chrome.onHeaderPointerDown}
        className={cn(
          "flex h-9 shrink-0 items-center justify-between gap-3 border-b border-border px-[var(--dash-pad)]",
          chrome.editing && "cursor-grab touch-none select-none bg-surface active:cursor-grabbing",
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          {chrome.handle}
          <SectionLabel id={id} className="truncate">
            {title}
          </SectionLabel>
          {titleAdornment}
        </div>
        {(meta || actions) && (
          <div className="flex shrink-0 items-center gap-3">
            {meta && <span className="hidden font-mono text-[11px] tabular-nums text-muted-foreground sm:inline">{meta}</span>}
            {actions}
          </div>
        )}
      </header>
      <div className={cn("min-h-0 flex-1", frame === "grid" && "overflow-auto overscroll-contain", bodyClassName)}>{children}</div>
    </section>
  );
};

export default Panel;
