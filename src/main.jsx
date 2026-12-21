import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import { readLaunch } from "./lib/source";
import { savedLanguage, setAvailability, setLanguage } from "./i18n";
import { cachedLanguageSettings } from "./lib/languageSettings";

readLaunch();

// Load the chosen language's words before the first screen, so it never flashes English
// (unless the admins turned languages off).
setAvailability(cachedLanguageSettings(), { switchNow: false });
setLanguage(savedLanguage(), { save: false })
  .catch(() => {})
  .finally(() => {
    createRoot(document.getElementById("root")).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
