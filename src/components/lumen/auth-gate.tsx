/**
 * Fenêtre affichée quand un visiteur sans compte veut lancer un deuxième audit.
 * Sur mobile elle remonte du bas de l'écran ; Échap ou un toucher à côté la ferme.
 */
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { AuthPanel } from "@/components/lumen/auth-panel";
import type { AccountUser } from "@/lib/account-store";

export function AuthGate({
  open,
  onClose,
  onSuccess,
  beforeRedirect,
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: (user: AccountUser) => void;
  beforeRedirect?: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-gate-title"
        onClick={(event) => event.stopPropagation()}
        className="sheet-in relative outline-none max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-bg p-7 pb-[max(1.75rem,env(safe-area-inset-bottom))] shadow-soft sm:rounded-3xl sm:p-9"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute right-2 top-2 grid size-11 place-items-center rounded-full text-muted active:bg-wash"
        >
          <X className="size-5" />
        </button>
        <h2 id="auth-gate-title" className="pr-10 text-title font-medium tracking-tight text-ink">
          Connectez-vous ou créez un compte gratuit
        </h2>
        <p className="mb-5 mt-2 text-sm leading-relaxed text-muted">
          Pour lancer un nouvel audit, identifiez-vous. Votre compte est gratuit et vous permet de
          retrouver votre historique et de suivre l’évolution de votre score.
        </p>
        <AuthPanel returnTo="/" onSuccess={onSuccess} beforeRedirect={beforeRedirect} />
      </div>
    </div>
  );
}
