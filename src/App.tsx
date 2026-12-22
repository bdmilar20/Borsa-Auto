import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { lazy, Suspense, type ReactNode } from "react";
import { BlankSkeleton, DashboardSkeleton, PageSkeleton } from "./components/layout/RouteSkeletons";
import RequireAuth from "./components/auth/RequireAuth";
import WatchlistSync from "./components/layout/WatchlistSync";
import RouteErrorBoundary from "./components/layout/RouteErrorBoundary";
import { AuthProvider } from "./lib/auth";

const pages = {
  dashboard: () => import("./pages/Dashboard"),
  car: () => import("./pages/CarDetail"),
  brand: () => import("./pages/BrandPage"),
  garage: () => import("./pages/Garage"),
  auctions: () => import("./pages/LiveAuctions"),
  methodology: () => import("./pages/Methodology"),
  data: () => import("./pages/DataQuality"),
  research: () => import("./pages/Research"),
  login: () => import("./pages/Login"),
  settings: () => import("./pages/Settings"),
  welcome: () => import("./pages/Onboarding"),
};
const Dashboard = lazy(pages.dashboard);
const CarDetail = lazy(pages.car);
const BrandPage = lazy(pages.brand);
const Garage = lazy(pages.garage);
const LiveAuctions = lazy(pages.auctions);
const Methodology = lazy(pages.methodology);
const DataQuality = lazy(pages.data);
const Research = lazy(pages.research);
const ResearchBrief = lazy(() => import("./pages/ResearchBrief"));
const Login = lazy(pages.login);
const Settings = lazy(pages.settings);
const Onboarding = lazy(pages.welcome);
const NotFound = lazy(() => import("./pages/NotFound"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));

const firstSegment = window.location.pathname.split("/")[1] || "dashboard";
if (firstSegment in pages) void pages[firstSegment as keyof typeof pages]();

const page = (element: ReactNode, fallback: ReactNode = <PageSkeleton />) => (
  <RouteErrorBoundary>
    <Suspense fallback={fallback}>{element}</Suspense>
  </RouteErrorBoundary>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5 * 60_000, gcTime: 30 * 60_000, refetchOnWindowFocus: false },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/login" element={page(<Login />, <BlankSkeleton />)} />
            <Route path="/auth/callback" element={page(<AuthCallback />, <BlankSkeleton />)} />
            <Route path="/methodology" element={page(<Methodology />)} />
            <Route path="/data" element={page(<DataQuality />)} />
            <Route path="/research" element={page(<Research />)} />
            <Route path="/research/:kind/:slug" element={page(<ResearchBrief />)} />
            <Route element={<RequireAuth />}>
              <Route element={<WatchlistSync />}>
                <Route path="/dashboard" element={page(<Dashboard />, <DashboardSkeleton />)} />
                <Route path="/brand/:make" element={page(<BrandPage />)} />
                <Route path="/car/:make/:model" element={page(<CarDetail />)} />
                <Route path="/garage" element={page(<Garage />)} />
                <Route path="/auctions" element={page(<LiveAuctions />)} />
                <Route path="/settings" element={page(<Settings />)} />
                <Route path="/welcome" element={page(<Onboarding />, <BlankSkeleton />)} />
              </Route>
            </Route>
            <Route path="*" element={page(<NotFound />, <BlankSkeleton />)} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
