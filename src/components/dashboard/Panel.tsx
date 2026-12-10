import type { ReactNode } from "react";
import SectionLabel from "@/components/shared/SectionLabel";
import { usePanelChrome, usePanelFrame } from "@/components/dashboard/panelFrame";
import { cn } from "@/lib/utils";

interface PanelProps {
  /** Heading id; also what the section is labelled by. */
  id: string;
  title: ReactNode;
  /** Quiet text at the right of the header: counts, the window, a legend. */
  meta?: ReactNode;
  /** Controls at the right of the header, after `meta`. */
  actions?: ReactNode;
  /** Adjacent to the title, e.g. an info button. */
  titleAdornment?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

/**
 * One convention for every dashboard panel: a square-cornered box on a 1px
 * rule, a 36px header carrying a mono label on the left and quiet meta on the
 * right, and a body. No shadows and no radius; rules do the separating.
 *
 * Padding and row heights come from `--dash-pad` / `--dash-row`, set on the
 * dashboard root, so the density toggle reaches every panel at once.
 *
 * On the grid the panel fills its cell and the body scrolls; while the layout
 * is being edited the header becomes the drag handle and carries a grip.
 */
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
