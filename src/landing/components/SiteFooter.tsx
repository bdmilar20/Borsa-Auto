import { Link } from "react-router-dom";
import Wordmark from "./Wordmark";
import { CONTACT_EMAIL, FOUNDED_YEAR, LEGAL_ENTITY } from "../config";

const SiteFooter = () => (
  <footer className="rule-top">
    <div className="mx-auto max-w-6xl px-6 py-16">
      <div className="flex flex-col gap-12 md:flex-row md:justify-between">
        <div className="max-w-xs">
          <Wordmark />
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            Market intelligence for the collector car market.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-12 sm:grid-cols-3">
          <div>
            <p className="eyebrow">Product</p>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a href="/#product" className="text-muted-foreground transition-colors hover:text-foreground">
                  What it does
                </a>
              </li>
              <li>
                <a href="/#thesis" className="text-muted-foreground transition-colors hover:text-foreground">
                  The thesis
                </a>
              </li>
              <li>
                <a href="/#access" className="text-muted-foreground transition-colors hover:text-foreground">
                  Request access
                </a>
              </li>
            </ul>
          </div>

          <div>
            <p className="eyebrow">Legal</p>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <Link to="/privacy" className="text-muted-foreground transition-colors hover:text-foreground">
                  Privacy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="text-muted-foreground transition-colors hover:text-foreground">
                  Terms
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="eyebrow">Contact</p>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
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
