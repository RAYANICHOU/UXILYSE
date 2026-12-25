/**
 * Connexion rapide (Google, Facebook) et par e-mail, réutilisée sur /compte et dans la fenêtre
 * qui s'ouvre au deuxième audit. Les boutons sociaux n'apparaissent que si le serveur les a configurés.
 */
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAccountStore, type AccountUser } from "@/lib/account-store";
import {
  checkAccountEmail,
  getAuthProviders,
  loginAccount,
  registerAccount,
  requestLoginCode,
  verifyLoginCode,
} from "@/lib/accounts";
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
  const [step, setStep] = useState<"email" | "password" | "code">("email");
  const [mode, setMode] = useState<"login" | "register">("register");
  const [socialOnly, setSocialOnly] = useState<"google" | "facebook" | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [providers, setProviders] = useState({ google: false, facebook: false, emailCode: false });

  useEffect(() => {
    hydrate();
    void getAuthProviders()
      .then(setProviders)
      .catch(() => {});
  }, [hydrate]);

  /** Étape 1 : l'e-mail dit s'il faut se connecter ou créer un compte. */
  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const result = await checkAccountEmail({ data: { email } });
      setSocialOnly(result.socialOnly);
      setMode(result.exists ? "login" : "register");
      setPassword("");
      setShowPassword(false);
      if (result.socialOnly) return;
      // Compte sans mot de passe (créé par code) : on envoie directement un code.
      if (result.exists && !result.hasPassword && providers.emailCode) {
        await sendCode();
      } else {
        setStep("password");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  function backToEmail() {
    setStep("email");
    setSocialOnly(null);
    setPassword("");
    setCode("");
  }

  /** Envoie le code par e-mail puis ouvre l'étape de saisie (appelée aussi pour « Renvoyer »). */
  async function sendCode() {
    await requestLoginCode({ data: { email } });
    setCode("");
    setStep("code");
    toast.success("Code envoyé par e-mail");
  }

  async function resendCode() {
    if (busy) return;
    setBusy(true);
    try {
      await sendCode();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const { user } = await verifyLoginCode({ data: { email, code } });
      await claimLocalAudits();
      track("account_created", { method: "email_code" });
      setUser(user);
      haptic();
      toast.success("Connexion réussie");
      onSuccess?.(user);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const { user } =
        mode === "register"
          ? await registerAccount({ data: { email, password } })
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
      {step === "email" ? (
        <form onSubmit={submitEmail} className="grid gap-5">
          <label className="grid gap-2 text-sm font-medium text-ink">
            E-mail
            <Input
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setSocialOnly(null);
              }}
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              placeholder="vous@exemple.com"
              required
            />
          </label>
          {socialOnly ? (
            <p role="status" className="rise-in -mt-1 text-caption text-muted">
              Ce compte a été créé avec {socialOnly === "google" ? "Google" : "Facebook"}. Utilisez
              l'icône {socialOnly === "google" ? "Google" : "Facebook"} ci-dessous.
            </p>
          ) : null}
          <Button type="submit" size="lg" loading={busy} className="w-full">
            Continuer
          </Button>
        </form>
      ) : step === "code" ? (
        <form onSubmit={submitCode} className="rise-in grid gap-5">
          <div className="flex items-center gap-2 rounded-2xl bg-wash py-2 pl-4 pr-2 text-sm">
            <span className="min-w-0 flex-1 truncate text-ink">{email}</span>
            <button
              type="button"
              onClick={backToEmail}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-pill px-3 text-caption font-medium text-muted transition-colors active:scale-95 [@media(hover:hover)]:hover:text-ink"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Modifier
            </button>
          </div>
          <label className="grid gap-2 text-sm font-medium text-ink">
            Code reçu par e-mail
            <Input
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              required
              minLength={6}
              maxLength={6}
              placeholder="123456"
              className="text-center text-lg tracking-[0.4em]"
            />
            <span className="text-caption font-normal text-subtle">
              Valable 10 minutes. Pensez à regarder vos courriers indésirables.
            </span>
          </label>
          <Button type="submit" size="lg" loading={busy} className="w-full">
            {busy ? "Un instant…" : "Valider"}
          </Button>
          <button
            type="button"
            onClick={() => void resendCode()}
            className="-mb-2 min-h-11 text-center text-sm text-muted underline underline-offset-4 [@media(hover:hover)]:hover:text-ink"
          >
            Renvoyer le code
          </button>
        </form>
      ) : (
        <form onSubmit={submit} className="rise-in grid gap-5">
          <div className="flex items-center gap-2 rounded-2xl bg-wash py-2 pl-4 pr-2 text-sm">
            <span className="min-w-0 flex-1 truncate text-ink">{email}</span>
            <button
              type="button"
              onClick={backToEmail}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-pill px-3 text-caption font-medium text-muted transition-colors active:scale-95 [@media(hover:hover)]:hover:text-ink"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Modifier
            </button>
          </div>
          <label className="grid gap-2 text-sm font-medium text-ink">
            {mode === "login" ? "Mot de passe" : "Créez un mot de passe"}
            <span className="relative block">
              <Input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                autoFocus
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
              <span className="text-caption font-normal text-subtle">
                Première visite : votre compte sera créé. 8 caractères minimum.
              </span>
            ) : null}
          </label>
          <Button type="submit" size="lg" loading={busy} className="w-full">
            {busy ? "Un instant…" : mode === "login" ? "Se connecter" : "Créer mon compte"}
          </Button>
          {providers.emailCode ? (
            <button
              type="button"
              onClick={() => void resendCode()}
              className="-mb-2 min-h-11 text-center text-sm text-muted underline underline-offset-4 [@media(hover:hover)]:hover:text-ink"
            >
              Recevoir un code par e-mail à la place
            </button>
          ) : null}
        </form>
      )}
      {social.length > 0 ? (
        <div className="mt-7">
          <div className="flex items-center gap-3 text-caption text-subtle" aria-hidden="true">
            <span className="h-px flex-1 bg-line" />
            ou continuer avec
            <span className="h-px flex-1 bg-line" />
          </div>
          <div className="mt-5 flex justify-center gap-3">
            {social.map((provider) => (
              <a
                key={provider.id}
                href={`/api/oauth/${provider.id}/start?returnTo=${encodeURIComponent(returnTo)}`}
                aria-label={provider.label}
                title={provider.label}
                onClick={() => {
                  track("account_created", { method: provider.id, step: "redirect" });
                  beforeRedirect?.();
                }}
                className="grid size-12 place-items-center rounded-full border border-line bg-surface transition-[transform,background-color] active:scale-95 [@media(hover:hover)]:hover:bg-wash"
              >
                {provider.icon}
              </a>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
