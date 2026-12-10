import { createRoot } from "react-dom/client";
import App from "./App.tsx";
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

createRoot(document.getElementById("root")!).render(<App />);
