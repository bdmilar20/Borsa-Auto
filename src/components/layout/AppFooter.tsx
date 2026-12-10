import { Link } from "react-router-dom";
import { DATA_SOURCE_NAME, DATA_SOURCE_URL, PRIVACY_URL, TERMS_URL } from "@/landing/config";

const link = "transition-colors hover:text-foreground";

/** Compact footer for app pages. The landing site carries the full version. */
const AppFooter = () => (
  <footer className="mt-16 border-t border-border py-6 text-xs text-muted-foreground">
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 font-mono uppercase tracking-[0.08em]">
        <Link to="/methodology" className={link}>
          How the index works
        </Link>
        <Link to="/data" className={link}>
          Data quality
        </Link>
        <a href={PRIVACY_URL} className={link}>
          Privacy
        </a>
        <a href={TERMS_URL} className={link}>
          Terms
        </a>
      </nav>
      <p>
        Data:{" "}
        <a href={DATA_SOURCE_URL} target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-foreground hover:underline">
          {DATA_SOURCE_NAME}
        </a>{" "}
        sold results, refreshed hourly. Market data, not an appraisal or investment advice.
      </p>
    </div>
  </footer>
);

export default AppFooter;
