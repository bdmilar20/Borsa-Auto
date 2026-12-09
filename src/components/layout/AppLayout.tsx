import TopNav from "./TopNav";

interface AppLayoutProps {
  children: React.ReactNode;
  rightPanel?: React.ReactNode;
}

/* Fluid: the app fills the viewport instead of sitting in a fixed-width column.
   Pages give panels more columns as the window grows (see MarketMovers). The
   2560px ceiling only stops ultra-wide monitors from stretching rows absurdly. */
const AppLayout = ({ children, rightPanel }: AppLayoutProps) => (
  <div className="min-h-screen bg-background">
    <TopNav />
    <div className="mx-auto flex min-h-screen w-full flex-col lg:flex-row max-w-[2560px] pt-14">
      <main className={`min-w-0 flex-1 px-6 py-8 lg:px-8 2xl:px-12 ${rightPanel ? "lg:pr-6 2xl:pr-8" : ""}`}>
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
