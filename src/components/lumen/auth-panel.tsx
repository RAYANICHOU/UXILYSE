/**
 * Connexion rapide (Google, Facebook) et par e-mail, réutilisée sur /compte et dans la fenêtre
 * qui s'ouvre au deuxième audit. Les boutons sociaux n'apparaissent que si le serveur les a configurés.
 */
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAccountStore, type AccountUser } from "@/lib/account-store";
import { getAuthProviders, loginAccount, registerAccount } from "@/lib/accounts";
import { claimLocalAudits } from "@/lib/claim-local";
import { useAuditStore } from "@/lib/audit-store";
import { haptic } from "@/lib/haptic";
import { track } from "@/lib/track";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}

function FacebookMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
      <path
        fill="#1877F2"
        d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07c0 6.02 4.39 11.02 10.13 11.93v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.69.24 2.69.24v2.97h-1.52c-1.49 0-1.96.93-1.96 1.88v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.09 24 18.09 24 12.07Z"
      />
    </svg>
  );
}

export function AuthPanel({
  returnTo = "/",
  onSuccess,
  beforeRedirect,
}: {
  returnTo?: string;
  onSuccess?: (user: AccountUser) => void;
  /** Appelé juste avant de quitter la page pour Google ou Facebook (sauvegarde de l'état en cours). */
  beforeRedirect?: () => void;
}) {
  const setUser = useAccountStore((s) => s.setUser);
  const hydrate = useAuditStore((s) => s.hydrate);
  const [mode, setMode] = useState<"login" | "register">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [providers, setProviders] = useState({ google: false, facebook: false });

  useEffect(() => {
    hydrate();
    void getAuthProviders()
      .then(setProviders)
      .catch(() => {});
  }, [hydrate]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const { user } =
        mode === "register"
          ? await registerAccount({ data: { name, email, password } })
          : await loginAccount({ data: { email, password } });
      await claimLocalAudits();
      if (mode === "register") track("account_created", { method: "email" });
      setUser(user);
      haptic();
      toast.success(mode === "register" ? "Compte créé" : "Connexion réussie");
      onSuccess?.(user);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  const social = [
    {
      id: "google",
      label: "Continuer avec Google",
      icon: <GoogleMark />,
      enabled: providers.google,
    },
    {
      id: "facebook",
      label: "Continuer avec Facebook",
      icon: <FacebookMark />,
      enabled: providers.facebook,
    },
  ].filter((provider) => provider.enabled);

  return (
    <div>
      {social.length > 0 ? (
        <>
          <div className="grid gap-2.5">
            {social.map((provider) => (
              <a
                key={provider.id}
                href={`/api/oauth/${provider.id}/start?returnTo=${encodeURIComponent(returnTo)}`}
                onClick={() => {
                  track("account_created", { method: provider.id, step: "redirect" });
                  beforeRedirect?.();
                }}
                className="inline-flex min-h-12 items-center justify-center gap-3 rounded-pill border border-line bg-surface px-5 text-sm font-medium text-ink transition-colors active:scale-[0.99] [@media(hover:hover)]:hover:bg-wash"
              >
                {provider.icon}
                {provider.label}
              </a>
            ))}
          </div>
          <div className="my-5 flex items-center gap-3 text-caption text-subtle" aria-hidden="true">
            <span className="h-px flex-1 bg-line" />
            ou par e-mail
            <span className="h-px flex-1 bg-line" />
          </div>
        </>
      ) : null}

      <form onSubmit={submit} className="grid gap-3">
        {mode === "register" ? (
          <label className="grid gap-1.5 text-sm font-medium text-ink">
            Nom
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              autoCapitalize="words"
              required
              minLength={2}
              maxLength={80}
            />
          </label>
        ) : null}
        <label className="grid gap-1.5 text-sm font-medium text-ink">
          E-mail
          <Input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            required
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-ink">
          Mot de passe
          <span className="relative block">
            <Input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
              minLength={mode === "register" ? 8 : 1}
              maxLength={256}
              className="pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              aria-pressed={showPassword}
              className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-muted transition-colors active:scale-95 [@media(hover:hover)]:hover:text-ink"
            >
              {showPassword ? (
                <EyeOff key="off" className="icon-swap size-[18px]" />
              ) : (
                <Eye key="on" className="icon-swap size-[18px]" />
              )}
            </button>
          </span>
          {mode === "register" ? (
            <span className="text-caption font-normal text-subtle">8 caractères minimum.</span>
          ) : null}
        </label>
        <Button type="submit" size="lg" loading={busy} className="mt-1 w-full">
          {busy ? "Un instant…" : mode === "login" ? "Se connecter" : "Créer mon compte"}
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-muted">
        {mode === "login" ? "Pas encore de compte ?" : "Déjà inscrit ?"}{" "}
        <button
          type="button"
          onClick={() => setMode(mode === "login" ? "register" : "login")}
          className="min-h-11 font-medium text-ink underline underline-offset-4"
        >
          {mode === "login" ? "Créer un compte" : "Se connecter"}
        </button>
      </p>
    </div>
  );
}
