// Vite's root for this build is landing/, so the entry module referenced by
// index.html has to live inside it. Everything real lives in src/landing/ —
// this file only bootstraps it.
import { createRoot } from "react-dom/client";
import LandingApp from "@/landing/LandingApp";
import "@/landing/landing.css";

createRoot(document.getElementById("root")!).render(<LandingApp />);
