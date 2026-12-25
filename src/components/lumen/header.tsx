/**
 * Navigation globale et accès aux préférences de thème.
 * Si le thème ou un lien global casse, commencer ici puis vérifier les
 * tokens de couleur dans styles.css.
 */
import { Link, useRouterState } from "@tanstack/react-router";
import { UserRound } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";
import { LumenMark } from "@/components/lumen/mark";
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

  return (
    <header className="flex items-center justify-between px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-16 sm:py-5 lg:px-20">
      <Link
        to="/"
        onClick={() => reset()}
        className="flex min-h-11 items-center gap-2 text-ink"
        aria-label="Uxilyse, accueil"
      >
        <LumenMark className="size-7" />
        <span className="text-body font-medium tracking-tight">Uxilyse</span>
      </Link>
      <div className="flex items-center gap-1.5">
        {phase === "report" && pathname === "/" ? (
          <Button variant="ghost" size="sm" onClick={reset} className="whitespace-nowrap">
            <span className="sm:hidden">Nouveau</span>
            <span className="hidden sm:inline">Nouvel audit</span>
          </Button>
        ) : null}
        {pathname !== "/designers" ? (
          <Button asChild variant="outline" size="sm" className="mr-1 border border-ink/20">
            <Link to="/designers">
              <span className="hidden sm:inline">Nous contacter</span>
              <span className="sm:hidden">Contact</span>
            </Link>
          </Button>
        ) : null}
        <Link
          to="/compte"
          aria-label={account ? "Mon compte" : "Se connecter"}
          title={account ? account.name : "Se connecter"}
          className="relative inline-flex size-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <UserRound className="size-4" strokeWidth={1.8} />
          {account ? (
            <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-praise ring-2 ring-bg" />
          ) : null}
        </Link>
        <ThemeToggle />
      </div>
    </header>
  );
}
