import TopNav from "./TopNav";

interface AppLayoutProps {
  children: React.ReactNode;
  rightPanel?: React.ReactNode;
  /** Replaces the top nav; the route skeletons pass an inert bar (see RouteSkeletons). */
  header?: React.ReactNode;
}

/* Fluid: the app fills the viewport instead of sitting in a fixed-width column.
   Pages give panels more columns as the window grows (see MarketMovers). The
   2560px ceiling only stops ultra-wide monitors from stretching rows absurdly. */
const AppLayout = ({ children, rightPanel, header = <TopNav /> }: AppLayoutProps) => (
  <div className="min-h-screen bg-background">
    {/* First tab stop: jump past the nav to the page (WCAG 2.4.1). */}
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:border focus:border-foreground focus:bg-background focus:px-3 focus:py-2 focus:font-mono focus:text-xs focus:text-foreground"
    >
      Skip to content
    </a>
    {header}
    <div className="mx-auto flex min-h-screen w-full flex-col lg:flex-row max-w-[2560px] pt-14 print:pt-0">
      <main id="main" tabIndex={-1} className={`min-w-0 flex-1 outline-none px-6 py-8 lg:px-8 2xl:px-12 ${rightPanel ? "lg:pr-6 2xl:pr-8" : ""}`}>
        {children}
      </main>
      {rightPanel && (
        <aside className="w-full shrink-0 space-y-6 border-t border-border p-6 lg:w-[300px] lg:border-l lg:border-t-0 2xl:w-[340px] min-[2200px]:w-[380px]">
          {rightPanel}
        </aside>
      )}
    </div>
  </div>
);

export default AppLayout;
