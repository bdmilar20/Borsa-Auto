import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import BrandLogo from "@/components/brand/BrandLogo";

const MARKETING_URL = "https://www.borsaauto.com";

/** Frame shared by the sign-in and password pages: logo, one column, nothing else. */
const AuthShell = ({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) => (
  <div className="flex min-h-screen flex-col bg-background">
    <header className="flex h-14 items-center justify-between border-b border-border px-6">
      <a href={MARKETING_URL} aria-label="Borsa Auto home" className="transition-opacity hover:opacity-80">
        <BrandLogo wordmarkClassName="text-[12px]" markClassName="h-[18px] w-[18px]" />
      </a>
      <Link
        to="/methodology"
        className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground transition-colors hover:text-foreground"
      >
        Methodology
      </Link>
    </header>

    <main className="flex flex-1 items-start justify-center px-6 pt-[14vh]">
      <div className="w-full max-w-[380px]">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
        {subtitle && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </main>
  </div>
);

export const Field = ({
  label,
  className = "",
  ...input
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <label className="block">
    <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{label}</span>
    <input
      {...input}
      className={`mt-2 block h-11 w-full border border-border bg-surface px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 hover:border-border-hover focus:border-foreground ${className}`}
    />
  </label>
);

export const SubmitButton = ({ busy, children }: { busy: boolean; children: ReactNode }) => (
  <button
    type="submit"
    disabled={busy}
    className="flex h-11 w-full items-center justify-center bg-foreground font-mono text-xs uppercase tracking-[0.1em] text-background transition-opacity hover:opacity-90 disabled:opacity-50"
  >
    {busy ? "Working…" : children}
  </button>
);

/** Errors and confirmations. Neutral on purpose: red and green mean price moves here. */
export const FormNote = ({ children }: { children: ReactNode }) => (
  <p role="status" className="border-l-2 border-foreground pl-3 text-sm leading-relaxed text-foreground">
    {children}
  </p>
);

export default AuthShell;
