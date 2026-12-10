import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import BrandLogo from "@/components/brand/BrandLogo";

/** Public, so it stands alone rather than inside the signed-in app chrome. */
const NotFound = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = "Not found · Borsa Auto";
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-6 text-center">
      <BrandLogo wordmarkClassName="text-[12px]" markClassName="h-[18px] w-[18px]" />
      <div>
        <p className="section-label">404</p>
        <h1 className="mt-3 font-display text-[30px] leading-tight text-foreground">Page not found</h1>
        <p className="mt-2 font-mono text-xs text-muted-foreground">{pathname}</p>
      </div>
      <Link
        to="/dashboard"
        className="border border-border px-4 py-2 font-mono text-[11px] uppercase tracking-[0.1em] text-foreground transition-colors hover:border-border-hover"
      >
        Go to the dashboard
      </Link>
    </div>
  );
};

export default NotFound;
