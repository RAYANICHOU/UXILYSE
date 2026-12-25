/**
 * Navigation globale et accès aux préférences de thème.
 * Si le thème ou un lien global casse, commencer ici puis vérifier les
 * tokens de couleur dans styles.css.
 */
import { Link, useRouterState } from "@tanstack/react-router";
import { MessageCircle, Plus, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { LumenLogo, LumenMark } from "@/components/lumen/mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useAccountStore } from "@/lib/account-store";
import { useAuditStore } from "@/lib/audit-store";

export function Header() {
  const phase = useAuditStore((s) => s.phase);
  const reset = useAuditStore((s) => s.reset);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const account = useAccountStore((s) => s.user);
  const refreshAccount = useAccountStore((s) => s.refresh);
  const [menuOpen, setMenuOpen] = useState(false);
  const showNewAudit = phase === "report" && pathname === "/";
  const showContact = pathname !== "/designers";

  // Le menu se referme à chaque changement de page et avec la touche Échap.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  useEffect(() => {
    void refreshAccount();
  }, [refreshAccount]);

  // Retour d'une connexion Google ou Facebook : message puis nettoyage de l'adresse.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const error = params.get("auth_error");
    const ok = params.get("auth") === "ok";
    if (!error && !ok) return;
    const messages: Record<string, string> = {
      cancelled: "Connexion annulée.",
      not_configured: "Cette connexion n'est pas encore disponible.",
      no_email: "Votre compte ne partage pas d'adresse e-mail : utilisez l'inscription par e-mail.",
      email_unverified: "L'adresse e-mail de ce compte n'est pas vérifiée.",
    };
    if (ok) toast.success("Connexion réussie");
    else toast.error(messages[error ?? ""] ?? "Connexion impossible. Réessayez.");
    params.delete("auth_error");
    params.delete("auth");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }, []);

  const menuItem =
    "flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-left text-body text-ink transition-colors hover:bg-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
  const itemMotion = (index: number) => ({
    transitionDelay: menuOpen ? `${70 + index * 45}ms` : "0ms",
  });
  const itemState = menuOpen ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0";
  const bar =
    "absolute left-0 h-[1.75px] w-full rounded-full bg-current transition-all duration-300 ease-[var(--ease-out)]";

  return (
    <header className="relative z-50 flex items-center justify-between px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-16 sm:py-5 lg:px-20">
      {/* Fond qui referme le menu mobile au toucher. */}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={() => setMenuOpen(false)}
        className={`fixed inset-0 bg-bg/60 backdrop-blur-sm transition-opacity duration-300 sm:hidden ${
          menuOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <Link
        to="/"
        onClick={() => reset()}
        className="relative flex min-h-11 items-center text-ink"
        aria-label="Uxilyse, accueil"
      >
        <LumenMark className="size-8 sm:hidden" />
        <LumenLogo className="max-sm:hidden" />
      </Link>
      <div className="relative flex items-center gap-1.5">
        {showNewAudit ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={reset}
            className="whitespace-nowrap max-sm:hidden"
          >
            Nouvel audit
          </Button>
        ) : null}
        {showContact ? (
          <Button
            asChild
            variant="outline"
            size="sm"
            className="mr-1 border border-ink/20 max-sm:hidden"
          >
            <Link to="/designers">Nous contacter</Link>
          </Button>
        ) : null}
        <Link
          to="/compte"
          aria-label={account ? "Mon compte" : "Se connecter"}
          title={account ? account.name : "Se connecter"}
          className="relative inline-flex size-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent max-sm:hidden"
        >
          <UserRound className="size-4" strokeWidth={1.8} />
          {account ? (
            <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-praise ring-2 ring-bg" />
          ) : null}
        </Link>
        <ThemeToggle />
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
          aria-expanded={menuOpen}
          aria-controls="menu-mobile"
          className="relative inline-flex size-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:hidden"
        >
          <span className="relative block h-3.5 w-[18px]">
            <span className={`${bar} top-0 ${menuOpen ? "translate-y-[6px] rotate-45" : ""}`} />
            <span className={`${bar} top-[6px] ${menuOpen ? "scale-x-0 opacity-0" : ""}`} />
            <span
              className={`${bar} top-[12px] ${menuOpen ? "-translate-y-[6px] -rotate-45" : ""}`}
            />
          </span>
        </button>
      </div>

      <nav
        id="menu-mobile"
        aria-label="Menu"
        inert={!menuOpen}
        className={`absolute inset-x-3 top-full origin-top rounded-lg border border-line bg-surface p-2 shadow-border backdrop-blur-xl transition-[opacity,transform,visibility] duration-300 ease-[var(--ease-out)] sm:hidden ${
          menuOpen
            ? "visible translate-y-0 scale-100 opacity-100"
            : "invisible -translate-y-2 scale-[0.97] opacity-0"
        }`}
      >
        {showNewAudit ? (
          <button
            type="button"
            onClick={() => {
              reset();
              setMenuOpen(false);
            }}
            style={itemMotion(0)}
            className={`${menuItem} transition-[opacity,transform,background-color] duration-300 ${itemState}`}
          >
            <Plus className="size-4 text-muted" strokeWidth={1.8} />
            Nouvel audit
          </button>
        ) : null}
        {showContact ? (
          <Link
            to="/designers"
            style={itemMotion(showNewAudit ? 1 : 0)}
            className={`${menuItem} transition-[opacity,transform,background-color] duration-300 ${itemState}`}
          >
            <MessageCircle className="size-4 text-muted" strokeWidth={1.8} />
            Nous contacter
          </Link>
        ) : null}
        <Link
          to="/compte"
          style={itemMotion((showNewAudit ? 1 : 0) + (showContact ? 1 : 0))}
          className={`${menuItem} transition-[opacity,transform,background-color] duration-300 ${itemState}`}
        >
          <span className="relative">
            <UserRound className="size-4 text-muted" strokeWidth={1.8} />
            {account ? (
              <span className="absolute -right-1 -top-1 size-2 rounded-full bg-praise ring-2 ring-surface" />
            ) : null}
          </span>
          <span className="min-w-0 flex-1 truncate">{account ? "Mon compte" : "Se connecter"}</span>
          {account ? (
            <span className="max-w-[40%] truncate text-caption text-subtle">{account.name}</span>
          ) : null}
        </Link>
      </nav>
    </header>
  );
}
