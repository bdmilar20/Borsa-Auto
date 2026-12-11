import { Component, type ErrorInfo, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import BrandLogo from "@/components/brand/BrandLogo";

/*
 * Pages load as separate chunks. If one fails to arrive (a deploy replaced it
 * and the one automatic reload in main.tsx has been spent, or the network
 * dropped), React.lazy throws, and with no boundary React unmounts the whole
 * app to a blank screen. This catches that, and any other render error, and
 * offers a reload in its place.
 */

const isChunkError = (error: Error) =>
  /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk/i.test(
    `${error.name} ${error.message}`,
  );

class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Route failed to render", error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const chunk = isChunkError(error);
    return (
      <div
        role="alert"
        className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-6 text-center"
      >
        <BrandLogo wordmarkClassName="text-[12px]" markClassName="h-[18px] w-[18px]" />
        <div>
          <h1 className="font-display text-[30px] leading-tight text-foreground">
            {chunk ? "This page could not load" : "Something went wrong"}
          </h1>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">
            {chunk
              ? "Borsa Auto may have been updated since this tab opened, or the connection dropped. Reloading fetches the current version."
              : "This page hit an error. Reloading usually clears it."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="border border-border px-4 py-2 font-mono text-[11px] uppercase tracking-[0.1em] text-foreground transition-colors hover:border-border-hover"
        >
          Reload
        </button>
      </div>
    );
  }
}

/** Keyed on the path, so leaving a failed page clears the error. */
const RouteErrorBoundary = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  return <Boundary key={pathname}>{children}</Boundary>;
};

export default RouteErrorBoundary;
