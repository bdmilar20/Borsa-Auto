import { createRoot } from "react-dom/client";
import LandingApp from "@/landing/LandingApp";
import "@/landing/landing.css";

const root = document.getElementById("root");
if (!root) throw new Error("Landing root element is missing");

createRoot(root).render(<LandingApp />);
