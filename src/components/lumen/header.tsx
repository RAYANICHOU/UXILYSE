/**
 * Navigation globale et accès aux préférences de thème.
 * Si le thème ou un lien global casse, commencer ici puis vérifier les
 * tokens de couleur dans styles.css.
 */
import { Link, useRouterState } from "@tanstack/react-router";
import { ArrowUpRight, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { LumenLogo, LumenMark } from "@/components/lumen/mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { logoutAccount } from "@/lib/accounts";
import { useAccountStore } from "@/lib/account-store";
import { useAuditStore } from "@/lib/audit-store";

export function Header() {
  const phase = useAuditStore((s) => s.phase);
  const reset = useAuditStore((s) => s.reset);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const account = useAccountStore((s) => s.user);
  const refreshAccount = useAccountStore((s) => s.refresh);
  const setAccount = useAccountStore((s) => s.setUser);
  const [menuOpen, setMenuOpen] = useState(false);
  const showNewAudit = phase === "report" && pathname === "/";
  const showAuditLink = showNewAudit || pathname !== "/";
  const showContact = pathname !== "/designers";

  // Le menu se referme à chaque changement de page et avec la touche Échap.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [menuOpen]);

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

  async function signOut() {
    setMenuOpen(false);
    try {
      await logoutAccount();
      setAccount(null);
      toast.success("Vous êtes déconnecté");
    } catch {
      toast.error("Déconnexion impossible. Réessayez.");
    }
  }

  const bar =
    "absolute left-0 h-[1.75px] w-full rounded-full bg-current transition-all duration-300 ease-[var(--ease-out)]";
  const row =
    "menu-item group flex items-center justify-between border-b border-white/10 py-5 text-left font-display text-[2rem] leading-none tracking-tight text-[#f5f5f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
  const delay = (index: number) => ({
    transitionDelay: menuOpen ? `${260 + index * 80}ms` : "0ms",
  });
  const links = [
    showAuditLink
      ? {
          key: "audit",
          to: "/" as const,
          label: showNewAudit ? "Nouvel audit" : "Auditer mon site",
          onClick: reset,
        }
      : null,
    showContact ? { key: "contact", to: "/designers" as const, label: "Nous contacter" } : null,
    {
      key: "compte",
      to: "/compte" as const,
      label: account ? "Mon compte" : "Se connecter",
      hint: account?.name,
    },
  ].filter((item) => item !== null);

  return (
    <header
      className={`relative z-50 flex items-center justify-between px-8 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-24 sm:py-5 lg:px-36 ${
        menuOpen ? "max-sm:text-[#f5f5f7]" : ""
      }`}
    >
      {/* Fond qui referme le menu mobile au toucher. */}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={() => setMenuOpen(false)}
        className={`fixed inset-0 bg-black/55 transition-opacity duration-500 sm:hidden ${
          menuOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <Link
        to="/"
        onClick={() => {
          reset();
          setMenuOpen(false);
        }}
        className={`relative z-10 flex min-h-11 items-center transition-colors duration-500 ${
          menuOpen ? "max-sm:text-[#f5f5f7]" : "text-ink"
        }`}
        aria-label="Uxilyse, accueil"
      >
        <LumenLogo />
      </Link>
      <div
        className={`relative z-10 flex items-center gap-1.5 ${
          menuOpen ? "max-sm:[&_button]:text-[#f5f5f7] max-sm:[&_button:hover]:bg-white/10" : ""
        }`}
      >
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
          className="relative inline-flex size-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:hidden"
        >
          <span className="relative block h-3.5 w-[20px]">
            <span className={`${bar} top-0 ${menuOpen ? "translate-y-[6px] rotate-45" : ""}`} />
            <span className={`${bar} top-[6px] ${menuOpen ? "scale-x-0 opacity-0" : ""}`} />
            <span
              className={`${bar} top-[12px] ${menuOpen ? "-translate-y-[6px] -rotate-45" : ""}`}
            />
          </span>
        </button>
      </div>

      <div className="menu-shell pointer-events-none fixed inset-x-0 top-0 sm:hidden">
        <nav
          id="menu-mobile"
          aria-label="Menu"
          inert={!menuOpen}
          data-open={menuOpen}
          className="menu-panel pointer-events-auto relative flex h-[min(80dvh,640px)] flex-col overflow-hidden px-8 pb-8 pt-[calc(max(1rem,env(safe-area-inset-top))+4.75rem)] sm:hidden"
        >
          <LumenMark className="pointer-events-none absolute -bottom-10 -right-8 size-64 text-white/[0.07]" />
          <ul className="relative">
            {links.map((item, index) => (
              <li key={item.key}>
                <Link
                  to={item.to}
                  onClick={() => {
                    item.onClick?.();
                    setMenuOpen(false);
                  }}
                  style={delay(index)}
                  className={row}
                >
                  <span className="flex items-baseline gap-3">
                    <span className="font-sans text-sm tracking-normal text-white/40">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    {item.label}
                  </span>
                  <span className="flex items-center gap-2">
                    {item.hint ? (
                      <span className="max-w-[7rem] truncate font-sans text-caption tracking-normal text-white/50">
                        {item.hint}
                      </span>
                    ) : null}
                    <ArrowUpRight
                      className="size-6 text-[#7db7ff] transition-transform duration-300 group-active:translate-x-0.5 group-active:-translate-y-0.5"
                      strokeWidth={1.6}
                    />
                  </span>
                </Link>
              </li>
            ))}
            {account ? (
              <li>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  style={delay(links.length)}
                  className={`${row} w-full`}
                >
                  <span className="flex items-baseline gap-3">
                    <span className="font-sans text-sm tracking-normal text-white/40">
                      {String(links.length + 1).padStart(2, "0")}
                    </span>
                    Se déconnecter
                  </span>
                </button>
              </li>
            ) : null}
          </ul>
          <p
            style={delay(links.length + 1)}
            className="menu-item relative mt-auto font-display text-title leading-tight tracking-tight text-white/90"
          >
            Évaluez.
            <br />
            Priorisez.
            <br />
            Améliorez<span className="text-[#7db7ff]">.</span>
          </p>
        </nav>
      </div>
    </header>
  );
}
