import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import MissingEnv from "@/components/layout/MissingEnv";
import { missingSupabaseEnv } from "@/integrations/supabase/client";
import "./index.css";

// After a deploy, a tab opened on the previous build asks for page chunks whose
// hashed names no longer exist. Reload once to pick up the new build instead of
// showing a blank page; the flag stops a loop if the chunk is genuinely missing.
window.addEventListener("vite:preloadError", (event) => {
  if (sessionStorage.getItem("borsa.chunkReload")) return;
  sessionStorage.setItem("borsa.chunkReload", "1");
  event.preventDefault();
  window.location.reload();
});
window.addEventListener("load", () => sessionStorage.removeItem("borsa.chunkReload"));

if (missingSupabaseEnv.length > 0) {
  console.error(`Missing ${missingSupabaseEnv.join(", ")}: copy .env.example to .env and set them.`);
}

const root = document.getElementById("root");
if (!root) throw new Error("App root element is missing");

createRoot(root).render(
  missingSupabaseEnv.length > 0 ? <MissingEnv names={missingSupabaseEnv} /> : <App />,
);
