import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { lazy, Suspense, type ReactNode } from "react";
import { BlankSkeleton, DashboardSkeleton, PageSkeleton } from "./components/layout/RouteSkeletons";
import RequireAuth from "./components/auth/RequireAuth";
import RouteErrorBoundary from "./components/layout/RouteErrorBoundary";
import { AuthProvider } from "./lib/auth";

// Pages load on demand: the entry chunk holds the shell, auth and the
// skeletons, and each route fetches its own code (and charts) when visited.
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

// Fetch the landing route's chunk now, alongside the session check, instead of
// after RequireAuth has rendered: lazy() reuses this same import.
const firstSegment = window.location.pathname.split("/")[1] || "dashboard";
if (firstSegment in pages) void pages[firstSegment as keyof typeof pages]();

const page = (element: ReactNode, fallback: ReactNode = <PageSkeleton />) => (
  <RouteErrorBoundary>
    <Suspense fallback={fallback}>{element}</Suspense>
  </RouteErrorBoundary>
);

// Market data changes hourly at most (the views refresh on an hourly cron), so
// a tab regaining focus is no reason to refetch it. Hooks that need a different
// freshness set their own staleTime.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5 * 60_000, gcTime: 30 * 60_000, refetchOnWindowFocus: false },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/login" element={page(<Login />, <BlankSkeleton />)} />
            <Route path="/auth/callback" element={page(<AuthCallback />, <BlankSkeleton />)} />
            {/* Public so the marketing site can link to it. */}
            <Route path="/methodology" element={page(<Methodology />)} />
            <Route path="/data" element={page(<DataQuality />)} />
            {/* Public too: a brief is made to be shared, and it reads only public results. */}
            <Route path="/research" element={page(<Research />)} />
            <Route path="/research/:kind/:slug" element={page(<ResearchBrief />)} />
            <Route element={<RequireAuth />}>
              <Route path="/dashboard" element={page(<Dashboard />, <DashboardSkeleton />)} />
              <Route path="/brand/:make" element={page(<BrandPage />)} />
              <Route path="/car/:make/:model" element={page(<CarDetail />)} />
              <Route path="/garage" element={page(<Garage />)} />
              <Route path="/auctions" element={page(<LiveAuctions />)} />
              <Route path="/settings" element={page(<Settings />)} />
              <Route path="/welcome" element={page(<Onboarding />, <BlankSkeleton />)} />
            </Route>
            <Route path="*" element={page(<NotFound />, <BlankSkeleton />)} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
