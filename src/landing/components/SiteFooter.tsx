import { Link } from "react-router-dom";
import BrandLogo from "@/components/brand/BrandLogo";
import {
  CONTACT_EMAIL,
  DASHBOARD_URL,
  DATA_SOURCE_NAME,
  DATA_QUALITY_URL,
  DATA_SOURCE_URL,
  FOUNDED_YEAR,
  LEGAL_ENTITY,
  METHODOLOGY_URL,
  RESEARCH_URL,
} from "../config";

const linkClass = "inline-flex min-h-10 items-center text-muted-foreground md:min-h-0 transition-colors hover:text-foreground";

const Column = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div>
    <p className="section-label text-foreground">{title}</p>
    <ul className="mt-5 space-y-3 text-sm">{children}</ul>
  </div>
);

/* Full-bleed: the rules and the oversized wordmark run edge to edge; the
   columns sit in the same content shell as the rest of the page. */
const SiteFooter = () => (
  <footer className="overflow-hidden border-t border-border bg-background">
    <div className="shell pt-16 md:pt-20">
      <div className="grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <BrandLogo />
          <p className="mt-5 max-w-xs text-sm leading-relaxed text-muted-foreground">
            Price data, indexes and research briefs for the collector car market, built from public auction results.
          </p>
          <p className="mt-6 inline-flex items-center gap-2.5 border border-border px-3 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
            <span aria-hidden className="h-1.5 w-1.5 bg-foreground" />
            Results ingested daily
          </p>
        </div>

        <div className="grid grid-cols-2 gap-10 sm:grid-cols-4 lg:col-span-8">
          <Column title="Product">
            <li><a href={DASHBOARD_URL} className={linkClass}>Dashboard</a></li>
            <li><a href={`${DASHBOARD_URL}#screener-heading`} className={linkClass}>Car pages</a></li>
            <li><a href={`${DASHBOARD_URL}#indexes-heading`} className={linkClass}>Indexes</a></li>
            <li><a href={RESEARCH_URL} className={linkClass}>Research briefs</a></li>
          </Column>
          <Column title="Resources">
            <li><a href={METHODOLOGY_URL} className={linkClass}>How the index works</a></li>
            <li><a href={DATA_QUALITY_URL} className={linkClass}>Data quality</a></li>
            <li>
              <a href={DATA_SOURCE_URL} target="_blank" rel="noreferrer" className={linkClass}>
                Data: {DATA_SOURCE_NAME}
              </a>
            </li>
          </Column>
          <Column title="Company">
            <li><a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>Contact</a></li>
          </Column>
          <Column title="Legal">
            <li><Link to="/privacy" className={linkClass}>Privacy</Link></li>
            <li><Link to="/terms" className={linkClass}>Terms</Link></li>
          </Column>
        </div>
      </div>

      <div className="mt-16 flex flex-col gap-3 border-t border-border pt-6 text-xs text-muted-foreground md:flex-row md:justify-between">
        <p>
          &copy; {FOUNDED_YEAR} {LEGAL_ENTITY}. All rights reserved.
        </p>
        <div className="space-y-1 md:text-right">
          <p>Data: {DATA_SOURCE_NAME} results, ingested daily; prices and indexes recomputed hourly.</p>
          <p>Borsa Auto is market data, not an appraisal or investment advice.</p>
        </div>
      </div>
    </div>

    <p
      aria-hidden
      className="mt-6 select-none whitespace-nowrap text-center font-mono font-semibold uppercase leading-[0.8] tracking-[0.04em] text-muted"
      style={{ fontSize: "clamp(3rem, 13.5vw, 16rem)", marginBottom: "-0.12em" }}
    >
      Borsa Auto
    </p>
  </footer>
);

export default SiteFooter;
