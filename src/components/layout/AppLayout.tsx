import AppSidebar from "./Sidebar";

interface AppLayoutProps {
  children: React.ReactNode;
  rightPanel?: React.ReactNode;
}

const AppLayout = ({ children, rightPanel }: AppLayoutProps) => (
  <div className="min-h-screen bg-background">
    <AppSidebar />
    <div className="ml-[220px] flex min-h-screen">
      <main className={`flex-1 max-w-[1400px] p-8 ${rightPanel ? 'pr-4' : ''}`}>
        {children}
      </main>
      {rightPanel && (
        <aside className="w-[300px] shrink-0 border-l border-border p-6 space-y-6">
          {rightPanel}
        </aside>
      )}
    </div>
  </div>
);

export default AppLayout;
