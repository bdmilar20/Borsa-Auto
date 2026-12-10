import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Building blocks shared by the long-form public pages (/methodology, /data). */

export const Para = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cn("mb-4 text-[15px] leading-relaxed text-muted-foreground", className)}>{children}</p>
);

export const Strong = ({ children }: { children: ReactNode }) => <span className="text-foreground">{children}</span>;

export const Code = ({ children }: { children: ReactNode }) => (
  <code className="break-all font-mono text-[13px] text-foreground">{children}</code>
);

/** Definition table: label column, value column, hairline rows. */
export const DefTable = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="mb-6 border border-border text-sm">
    {rows.map(([k, v]) => (
      <div key={k} className="grid grid-cols-1 gap-1 border-b border-border px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-6">
        <dt className="text-muted-foreground">{k}</dt>
        <dd className="font-mono text-[13px] text-foreground">{v}</dd>
      </div>
    ))}
  </dl>
);

/** Numbered section with a hairline rule, as on the methodology page. */
export const DocSection = ({ id, n, title, children }: { id: string; n: number; title: string; children: ReactNode }) => (
  <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 border-t border-border pb-12 pt-8">
    <h2 id={`${id}-h`} className="mb-5 flex items-baseline gap-4 text-xl font-medium tracking-[-0.02em] text-foreground">
      <span className="font-mono text-xs text-muted-foreground">{String(n).padStart(2, "0")}</span>
      {title}
    </h2>
    {children}
  </section>
);
