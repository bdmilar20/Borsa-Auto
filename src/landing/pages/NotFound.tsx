import { Link } from "react-router-dom";
import SiteHeader from "../components/SiteHeader";
import SiteFooter from "../components/SiteFooter";

const NotFound = () => (
  <div className="flex min-h-screen flex-col bg-background">
    <SiteHeader />
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-32">
      <p className="font-mono-num text-sm uppercase tracking-[0.14em] text-amber/80">Error 404</p>
      <h1 className="display-lg mt-5 text-foreground">No listing here.</h1>
      <p className="mt-5 max-w-md leading-relaxed text-muted-foreground">
        That page doesn&rsquo;t exist. Head back to the front page.
      </p>
      <Link
        to="/"
        className="mt-9 inline-flex w-fit items-center justify-center rounded-md border border-border px-6 py-3 text-sm font-medium text-foreground transition-colors hover:border-border-hover hover:bg-surface"
      >
        Back to Borsa Auto
      </Link>
    </main>
    <SiteFooter />
  </div>
);

export default NotFound;
