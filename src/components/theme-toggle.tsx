import { haptic } from "@/lib/haptic";
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

function getSavedDarkMode() {
  if (typeof window === "undefined") return true;
  try {
    const currentTheme = window.localStorage.getItem("uxilyse.theme");
    const savedTheme = currentTheme ?? window.localStorage.getItem("uxify.theme");
    if (savedTheme && !currentTheme) {
      try {
        window.localStorage.setItem("uxilyse.theme", savedTheme);
        window.localStorage.removeItem("uxify.theme");
      } catch {
        // Keep using the legacy preference if storage migration is unavailable.
      }
    }
    // Sombre par défaut : seul un choix explicite du mode clair le désactive.
    return savedTheme !== "light";
  } catch {
    return true;
  }
}

export function ThemeToggle() {
  const [darkMode, setDarkMode] = useState(true);
  const [themeLoaded, setThemeLoaded] = useState(false);

  useEffect(() => {
    setDarkMode(getSavedDarkMode());
    setThemeLoaded(true);
  }, []);

  useEffect(() => {
    if (!themeLoaded) return;
    document.documentElement.dataset.theme = darkMode ? "dark" : "light";
    // Le choix de l'utilisateur prime sur la préférence du système : on aligne toutes les balises.
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.removeAttribute("media");
      meta.setAttribute("content", darkMode ? "#080d18" : "#f5f5f7");
    });
    try {
      window.localStorage.setItem("uxilyse.theme", darkMode ? "dark" : "light");
    } catch {
      // The selected theme remains active for the current page.
    }
  }, [darkMode, themeLoaded]);

  return (
    <button
      type="button"
      aria-label={darkMode ? "Activer le mode clair" : "Activer le mode sombre"}
      aria-pressed={darkMode}
      title={darkMode ? "Mode clair" : "Mode sombre"}
      onClick={() => {
        // Fondu doux des couleurs pendant le changement de thème.
        const root = document.documentElement;
        root.classList.add("theme-switching");
        window.setTimeout(() => root.classList.remove("theme-switching"), 400);
        haptic();
        setDarkMode((current) => !current);
      }}
      className="inline-flex size-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {darkMode ? (
        <Sun key="sun" className="icon-swap size-4" strokeWidth={1.8} />
      ) : (
        <Moon key="moon" className="icon-swap size-4" strokeWidth={1.8} />
      )}
    </button>
  );
}
