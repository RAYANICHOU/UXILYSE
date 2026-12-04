/**
 * Navigation globale et préférences de thème.
 * Si le mode sombre ou un lien global casse, commencer ici puis vérifier les
 * tokens de couleur dans styles.css.
 */
import { Link, useRouterState } from "@tanstack/react-router";
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { LumenMark } from "@/components/lumen/mark";
import { Button } from "@/components/ui/button";
import { useAuditStore } from "@/lib/audit-store";

function getSavedDarkMode() {
  if (typeof window === "undefined") return true;
  try {
    const savedTheme =
      window.localStorage.getItem("uxilyse.theme") ?? window.localStorage.getItem("uxify.theme");
    if (savedTheme && !window.localStorage.getItem("uxilyse.theme")) {
      try {
        window.localStorage.setItem("uxilyse.theme", savedTheme);
        window.localStorage.removeItem("uxify.theme");
      } catch {
        // Keep using the legacy preference if storage migration is unavailable.
      }
    }
    return savedTheme !== "light";
  } catch {
    return true;
  }
}

export function Header() {
  const phase = useAuditStore((s) => s.phase);
  const reset = useAuditStore((s) => s.reset);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [darkMode, setDarkMode] = useState(true);
  const [themeLoaded, setThemeLoaded] = useState(false);

  useEffect(() => {
    setDarkMode(getSavedDarkMode());
    setThemeLoaded(true);
  }, []);

  useEffect(() => {
    if (!themeLoaded) return;
    document.documentElement.dataset.theme = darkMode ? "dark" : "light";
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", darkMode ? "#17181c" : "#f5f5f7");
    window.localStorage.setItem("uxilyse.theme", darkMode ? "dark" : "light");
  }, [darkMode, themeLoaded]);

  return (
    <header className="flex items-center justify-between px-4 py-5 sm:px-16 lg:px-20">
      <Link
        to="/"
        onClick={() => reset()}
        className="flex min-h-11 items-center gap-2 text-ink"
        aria-label="Uxilyse, accueil"
      >
        <LumenMark className="size-7" />
        <span className="text-body font-medium tracking-tight">Uxilyse</span>
      </Link>
      <div className="flex items-center gap-1">
        {phase === "report" && pathname === "/" ? (
          <Button variant="ghost" size="sm" onClick={reset} className="whitespace-nowrap">
            <span className="sm:hidden">Nouveau</span>
            <span className="hidden sm:inline">Nouvel audit</span>
          </Button>
        ) : null}
        <Button asChild size="sm" className="mr-1">
          <Link to="/designers">
            <span className="hidden sm:inline">Nous contacter</span>
            <span className="sm:hidden">Contact</span>
          </Link>
        </Button>
        <button
          type="button"
          aria-label={darkMode ? "Activer le mode clair" : "Activer le mode sombre"}
          aria-pressed={darkMode}
          title={darkMode ? "Mode clair" : "Mode sombre"}
          onClick={() => setDarkMode((current) => !current)}
          className="inline-flex size-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {darkMode ? (
            <Sun className="size-4" strokeWidth={1.8} />
          ) : (
            <Moon className="size-4" strokeWidth={1.8} />
          )}
        </button>
      </div>
    </header>
  );
}
