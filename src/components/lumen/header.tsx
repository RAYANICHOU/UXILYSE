/**
 * Navigation globale et accès aux préférences de thème.
 * Si le thème ou un lien global casse, commencer ici puis vérifier les
 * tokens de couleur dans styles.css.
 */
import { Link, useRouterState } from "@tanstack/react-router";
import { LumenMark } from "@/components/lumen/mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useAuditStore } from "@/lib/audit-store";

export function Header() {
  const phase = useAuditStore((s) => s.phase);
  const reset = useAuditStore((s) => s.reset);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <header className="flex items-center justify-between px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-16 sm:py-5 lg:px-20">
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
        {pathname !== "/designers" ? (
          <Button asChild size="sm" className="mr-1">
            <Link to="/designers">
              <span className="hidden sm:inline">Nous contacter</span>
              <span className="sm:hidden">Contact</span>
            </Link>
          </Button>
        ) : null}
        <ThemeToggle />
      </div>
    </header>
  );
}
