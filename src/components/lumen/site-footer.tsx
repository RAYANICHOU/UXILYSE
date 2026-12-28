/**
 * Pied de page discret : deux liens vers les pages de contenu, puis la mention de droits.
 * Volontairement court : il aide à la découverte des pages (et au référencement) sans
 * concurrencer la simplicité de l'accueil.
 */
import { Link } from "@tanstack/react-router";

export function SiteFooter() {
  return (
    <footer className="no-print mx-auto w-full max-w-3xl px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-6 sm:px-5">
      <nav aria-label="Ressources" className="flex flex-wrap items-center justify-center gap-x-2">
        <Link
          to="/methode-audit"
          className="inline-flex min-h-11 items-center px-3 text-caption text-subtle transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Méthode d’audit
        </Link>
        <Link
          to="/checklist-ux-mobile"
          className="inline-flex min-h-11 items-center px-3 text-caption text-subtle transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Checklist UX mobile
        </Link>
      </nav>
      <p className="mt-1 text-center text-caption text-subtle/80">© 2026 Uxilyse</p>
    </footer>
  );
}
