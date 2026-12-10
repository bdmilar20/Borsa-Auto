import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Dashboard from "./pages/Dashboard";
import CarDetail from "./pages/CarDetail";
import BrandPage from "./pages/BrandPage";
import Garage from "./pages/Garage";
import LiveAuctions from "./pages/LiveAuctions";
import Methodology from "./pages/Methodology";
import DataQuality from "./pages/DataQuality";
import Research from "./pages/Research";
import ResearchBrief from "./pages/ResearchBrief";
import NotFound from "./pages/NotFound";
import Login from "./pages/Login";
import AuthCallback from "./pages/AuthCallback";
import Settings from "./pages/Settings";
import Onboarding from "./pages/Onboarding";
import RequireAuth from "./components/auth/RequireAuth";
import { AuthProvider } from "./lib/auth";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/login" element={<Login />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            {/* Public so the marketing site can link to it. */}
            <Route path="/methodology" element={<Methodology />} />
            <Route path="/data" element={<DataQuality />} />
            {/* Public too: a brief is made to be shared, and it reads only public results. */}
            <Route path="/research" element={<Research />} />
            <Route path="/research/:kind/:slug" element={<ResearchBrief />} />
            <Route element={<RequireAuth />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/brand/:make" element={<BrandPage />} />
              <Route path="/car/:make/:model" element={<CarDetail />} />
              <Route path="/garage" element={<Garage />} />
              <Route path="/auctions" element={<LiveAuctions />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/welcome" element={<Onboarding />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
