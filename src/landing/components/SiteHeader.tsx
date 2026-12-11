import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import BrandLogo from "@/components/brand/BrandLogo";
import { LOGIN_URL, RESEARCH_URL, SIGNUP_URL } from "../config";

const NAV = [
  { label: "Product", href: "/#product" },
  { label: "Research", href: RESEARCH_URL },
  { label: "How the index works", href: "/#how" },
];

const SiteHeader = () => {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 border-b transition-colors duration-300 ${
        scrolled ? "border-border bg-background/85 backdrop-blur-xl" : "border-transparent"
      }`}
    >
      <div className="shell flex h-14 items-center justify-between">
        <div className="flex items-center gap-4 sm:gap-10">
          <Link to="/" aria-label="Borsa Auto home" className="flex min-h-10 items-center transition-opacity hover:opacity-80">
            <BrandLogo wordmarkClassName="text-[12px]" markClassName="h-[18px]" />
          </Link>
          <nav className="hidden items-center gap-7 md:flex" aria-label="Primary">
            {NAV.map((link) => (
              <a key={link.href} href={link.href} className="label-mono text-muted-foreground transition-colors hover:text-foreground">
                {link.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <a href={LOGIN_URL} className="label-mono inline-flex min-h-10 items-center whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground">
            Sign in
          </a>
          <a href={SIGNUP_URL} className="label-mono inline-flex min-h-10 items-center whitespace-nowrap bg-foreground px-4 text-background transition-opacity hover:opacity-90">
            Get started
          </a>
        </div>
      </div>
    </header>
  );
};

export default SiteHeader;
