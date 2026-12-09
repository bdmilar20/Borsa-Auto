import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import BrandLogo from "@/components/brand/BrandLogo";
import { LOGIN_URL, SIGNUP_URL } from "../config";

type NavLink = { label: string; href: string };

const NAV: NavLink[] = [
  { label: "Index", href: "/#index" },
  { label: "Product", href: "/#product" },
  { label: "Who it's for", href: "/#who" },
];

const SiteHeader = () => {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
        scrolled ? "border-b border-border bg-background/80 backdrop-blur-xl" : "border-b border-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6 lg:px-10">
        <Link to="/" className="transition-opacity hover:opacity-80" aria-label="Borsa Auto home">
          <BrandLogo />
        </Link>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Primary">
          {NAV.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="label-mono text-muted-foreground transition-colors hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-5 sm:gap-6">
          <a href={LOGIN_URL} className="label-mono whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground">
            Log in
          </a>
          <a
            href={SIGNUP_URL}
            className="label-mono whitespace-nowrap bg-foreground px-4 py-2.5 text-background transition-opacity hover:opacity-90"
          >
            Get started
          </a>
        </div>
      </div>
    </header>
  );
};

export default SiteHeader;
