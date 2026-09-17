import { Link } from "react-router-dom";
import BrandLogo from "@/components/brand/BrandLogo";
import { CONTACT_EMAIL, FOUNDED_YEAR, LEGAL_ENTITY } from "../config";

const columnHeading = "text-sm font-medium text-foreground";
const linkClass = "text-muted-foreground transition-colors hover:text-foreground";

const SiteFooter = () => (
  <footer className="border-t border-border">
    <div className="mx-auto max-w-6xl px-6 py-16">
      <div className="flex flex-col gap-12 md:flex-row md:justify-between">
        <div className="max-w-xs">
          <BrandLogo wordmarkClassName="text-[19px]" />
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            Price data for the collector car market.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-12 sm:grid-cols-3">
          <div>
            <p className={columnHeading}>Product</p>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a href="/#product" className={linkClass}>
                  What it does
                </a>
              </li>
              <li>
                <a href="/#who" className={linkClass}>
                  Who it&rsquo;s for
                </a>
              </li>
              <li>
                <a href="/#access" className={linkClass}>
                  Request access
                </a>
              </li>
            </ul>
          </div>

          <div>
            <p className={columnHeading}>Legal</p>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <Link to="/privacy" className={linkClass}>
                  Privacy
                </Link>
              </li>
              <li>
                <Link to="/terms" className={linkClass}>
                  Terms
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className={columnHeading}>Contact</p>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>
                  {CONTACT_EMAIL}
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="mt-14 flex flex-col gap-3 border-t border-border pt-8 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>
          &copy; {FOUNDED_YEAR} {LEGAL_ENTITY}. All rights reserved.
        </p>
        <p>
          Auction data is aggregated from public sources and provided for information only. Not
          investment advice.
        </p>
      </div>
    </div>
  </footer>
);

export default SiteFooter;
