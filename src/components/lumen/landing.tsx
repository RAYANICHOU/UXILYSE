/**
 * Formulaire de départ : URL, captures, exemples et audits récents.
 * Si un clic ou une saisie ne fonctionne plus, commencer ici avant de modifier
 * le moteur d'audit ou les composants UI génériques.
 */
import { ArrowRight, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { AuthGate } from "@/components/lumen/auth-gate";
import { Dropzone } from "@/components/lumen/dropzone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { compressImage, isImageFile } from "@/lib/compress-image";
import { useAccountStore } from "@/lib/account-store";
import { makeRecord, useAuditStore } from "@/lib/audit-store";
import { runAudit } from "@/lib/run-audit";
import { track } from "@/lib/track";

const SAMPLES = [
  { label: "Apple", url: "https://www.apple.com" },
  { label: "Linear", url: "https://linear.app" },
  { label: "Stripe", url: "https://stripe.com" },
];

const FREE_USED_KEY = "uxilyse.free-used";
const PENDING_AUDIT_KEY = "uxilyse.pending-audit";

function readFlag(storage: Storage | undefined, key: string) {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeFlag(storage: Storage | undefined, key: string, value: string | null) {
  try {
    if (value === null) storage?.removeItem(key);
    else storage?.setItem(key, value);
  } catch {
    // Stockage indisponible : le serveur applique de toute façon la règle.
  }
}

export function Landing() {
  const [ready, setReady] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const gatePending = useRef<string | undefined>(undefined);
  const accountUser = useAccountStore((s) => s.user);
  const url = useAuditStore((s) => s.url);
  const setUrl = useAuditStore((s) => s.setUrl);
  const images = useAuditStore((s) => s.images);
  const addImages = useAuditStore((s) => s.addImages);
  const recents = useAuditStore((s) => s.recents);
  const openRecent = useAuditStore((s) => s.openRecent);
  const removeRecent = useAuditStore((s) => s.removeRecent);
  const startAudit = useAuditStore((s) => s.startAudit);
  const finishAudit = useAuditStore((s) => s.finishAudit);
  const failAudit = useAuditStore((s) => s.failAudit);
  const setEngineMode = useAuditStore((s) => s.setEngineMode);
  const isCurrentRequest = useAuditStore((s) => s.isCurrentRequest);
  const urlInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setReady(true);
    function onPaste(event: ClipboardEvent) {
      const files = Array.from(event.clipboardData?.files ?? []).filter(isImageFile);
      if (!files.length) return;
      event.preventDefault();
      void Promise.all(files.slice(0, 4).map(compressImage))
        .then(addImages)
        .catch(() => toast.error("Collage impossible."));
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addImages]);

  function openGate(pendingUrl: string) {
    gatePending.current = pendingUrl;
    track("auth_gate_shown");
    setGateOpen(true);
  }

  // Retour de Google ou Facebook : on relance l'audit qui était en attente.
  useEffect(() => {
    if (!accountUser) return;
    const pending = readFlag(window.sessionStorage, PENDING_AUDIT_KEY);
    if (!pending) return;
    writeFlag(window.sessionStorage, PENDING_AUDIT_KEY, null);
    setUrl(pending);
    void submit(pending);
    // Une seule reprise par connexion.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountUser]);

  async function submit(nextUrl?: string, retry = false) {
    const selectedImages = useAuditStore.getState().images;
    const enteredUrl = nextUrl ?? urlInputRef.current?.value ?? url;
    const trimmed = selectedImages.length > 0 ? "" : enteredUrl.trim();
    if (!trimmed && selectedImages.length === 0) {
      toast.error("Ajoutez un lien ou une capture pour commencer.");
      return;
    }
    // Deuxième audit sans compte : on propose de se connecter avant de lancer l'analyse.
    await useAccountStore.getState().refresh();
    if (!useAccountStore.getState().user && readFlag(window.localStorage, FREE_USED_KEY) === "1") {
      openGate(trimmed);
      return;
    }

    const requestId = startAudit();
    setEngineMode("ai");
    track(retry ? "audit_retried" : "audit_started", {
      mode: selectedImages.length > 0 ? "captures" : "url",
    });
    const started = performance.now();
    try {
      const result = await runAudit({
        data: {
          url: trimmed || undefined,
          // The AI receives the actual image; preview URLs are browser-local only.
          images: selectedImages.map(({ name, mime, dataBase64 }) => ({
            name,
            mime,
            dataBase64,
          })),
        },
      });
      if (!isCurrentRequest(requestId)) return;
      if (!result.ok && result.errorKind === "auth_required") {
        failAudit();
        writeFlag(window.localStorage, FREE_USED_KEY, "1");
        openGate(trimmed);
        return;
      }
      if (!result.ok) {
        failAudit();
        track("audit_failed", { kind: result.errorKind });
        toast.error(result.error, {
          action: { label: "Réessayer", onClick: () => void submit(trimmed || undefined, true) },
        });
        return;
      }
      track("audit_succeeded", { score: result.report.score });
      if (!useAccountStore.getState().user) writeFlag(window.localStorage, FREE_USED_KEY, "1");
      const record = makeRecord(result.report, {
        url: trimmed || undefined,
        imageCount: selectedImages.length,
        site: result.site,
        serverId: result.auditId,
      });
      const shot = result.screenshot
        ? `data:${result.screenshot.mime};base64,${result.screenshot.base64}`
        : (selectedImages[0]?.previewUrl ?? null);
      finishAudit(record, shot);
    } catch {
      if (!isCurrentRequest(requestId)) return;
      failAudit();
      track("audit_failed", { kind: "network" });
      toast.error("L’analyse n’a pas pu aboutir. Réessayez dans quelques instants.", {
        action: { label: "Réessayer", onClick: () => void submit(trimmed || undefined, true) },
      });
    } finally {
      console.info("[lumen] audit request round-trip timing", {
        durationMs: Math.round(performance.now() - started),
        imageCount: selectedImages.length,
        imagePayloadBytes: selectedImages.reduce(
          (total, image) => total + Math.ceil(image.dataBase64.length * 0.75),
          0,
        ),
      });
    }
  }

  function onGateSuccess() {
    setGateOpen(false);
    const pending = gatePending.current;
    gatePending.current = undefined;
    void submit(pending || undefined);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void submit();
  }

  return (
    <div className="w-full pt-5 sm:pt-12">
      <AuthGate
        open={gateOpen}
        onClose={() => setGateOpen(false)}
        onSuccess={onGateSuccess}
        beforeRedirect={() => {
          const pending = gatePending.current;
          if (pending) writeFlag(window.sessionStorage, PENDING_AUDIT_KEY, pending);
        }}
      />
      <main className="mx-auto flex w-full max-w-3xl flex-col items-center px-4 pb-12 sm:px-5 sm:pb-16">
        <h1 className="lumen-enter-2 mt-4 w-full max-w-xl text-center text-display font-medium leading-tight tracking-tight text-ink">
          Améliorez votre site
        </h1>
        <p className="lumen-enter-3 mt-5 max-w-lg text-center text-body leading-relaxed text-muted">
          Collez un lien ou déposez vos captures.
        </p>

        <form
          onSubmit={onSubmit}
          aria-busy={!ready}
          className="lumen-enter-4 mt-8 w-full max-w-xl sm:mt-10"
        >
          <div
            className={`flex flex-col gap-3 sm:flex-row sm:items-center ${images.length > 0 ? "justify-center" : ""}`}
          >
            {images.length === 0 ? (
              <div className="landing-search-sheen relative min-w-0 sm:flex-1">
                <Input
                  ref={urlInputRef}
                  disabled={!ready}
                  className="relative z-10 min-w-0 bg-transparent shadow-none focus-visible:shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 sm:flex-1"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  placeholder="https://votre-produit.com"
                  inputMode="url"
                  enterKeyHint="go"
                  autoComplete="url"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label="Adresse du site à auditer"
                />
              </div>
            ) : null}
            <Button
              type="submit"
              size="lg"
              disabled={!ready}
              className={images.length > 0 ? "w-fit self-center" : "w-full sm:w-auto"}
              onClick={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              {!ready ? "Préparation…" : images.length > 0 ? "Analyser les captures" : "Analyser"}
              <ArrowRight
                className="size-4 transition-transform duration-200 [@media(hover:hover)]:group-hover/btn:translate-x-0.5"
                strokeWidth={1.8}
              />
            </Button>
          </div>
          <div className="mt-4">
            <Dropzone />
          </div>
        </form>

        <div className="mt-8 flex w-full max-w-xl flex-wrap items-center justify-center gap-2">
          <p className="w-full text-center text-caption text-subtle">
            Essai rapide · un clic lance l’audit
          </p>
          {SAMPLES.map((sample) => (
            <button
              key={sample.url}
              type="button"
              onClick={() => {
                setUrl(sample.url);
                void submit(sample.url);
              }}
              disabled={!ready || images.length > 0}
              className="h-11 rounded-pill bg-surface/60 px-5 text-sm text-ink shadow-border transition-[background-color,transform] duration-150 hover:bg-wash active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-40"
            >
              {sample.label}
            </button>
          ))}
        </div>

        {recents.length > 0 ? (
          <section
            className="mt-12 w-full max-w-xl sm:mt-16"
            aria-labelledby="recent-audits-heading"
          >
            <h2
              id="recent-audits-heading"
              className="text-caption font-medium tracking-wide text-subtle uppercase"
            >
              Audits récents
            </h2>
            <ul className="landing-glass mt-3 overflow-hidden rounded-lg">
              {recents.slice(0, 5).map((item, index) => (
                <li key={item.id} className="rise-in" style={{ animationDelay: `${index * 50}ms` }}>
                  {index > 0 ? <div className="mx-5 h-px bg-line" /> : null}
                  <div className="flex min-h-11 items-center gap-3 px-5 py-3 transition-colors duration-150 hover:bg-bg/80">
                    <button
                      type="button"
                      onClick={() => openRecent(item.id)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-4 py-1 text-left"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">
                          {item.report.productName}
                        </span>
                        <span className="mt-0.5 block truncate text-caption text-muted">
                          {item.url?.replace(/^https?:\/\//, "") ??
                            `${item.imageCount} capture${item.imageCount > 1 ? "s" : ""}`}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-medium tabular-nums text-ink">
                        {item.report.score}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Supprimer l’audit de ${item.report.productName}`}
                      title="Supprimer"
                      onClick={() => removeRecent(item.id)}
                      className="grid size-11 shrink-0 place-items-center rounded-full text-subtle transition-colors hover:bg-wash hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <Trash2 className="size-4" strokeWidth={1.8} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section
          id="fonctionnement"
          className="mt-14 w-full max-w-xl sm:mt-20"
          aria-labelledby="how-it-works-heading"
        >
          <h2
            id="how-it-works-heading"
            className="mb-6 text-center text-caption font-medium tracking-wide text-subtle uppercase"
          >
            Comment fonctionne l’audit
          </h2>
          <div className="grid gap-4 text-center sm:grid-cols-3 sm:gap-6">
            {[
              {
                step: "01",
                title: "Observer",
                body: "Le site ou vos captures sont analysés avec un regard neuf.",
              },
              {
                step: "02",
                title: "Évaluer",
                body: "Clarté, hiérarchie, guidage et confiance : les points clés de l’expérience.",
              },
              {
                step: "03",
                title: "Agir",
                body: "Un score sur 100, des constats priorisés et des actions concrètes.",
              },
            ].map((item) => (
              <div key={item.step} className="landing-glass-step">
                <p className="text-caption font-medium tabular-nums text-subtle">{item.step}</p>
                <h3 className="mt-2 text-sm font-medium text-ink">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line/60 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:py-5">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <nav
            aria-label="Liens de pied de page"
            className="flex flex-wrap items-center gap-x-5 gap-y-1"
          >
            <a
              href="#fonctionnement"
              className="inline-flex min-h-11 items-center text-caption text-muted transition-colors hover:text-ink"
            >
              Comment fonctionne l’audit
            </a>
            <Link
              to="/designers"
              className="inline-flex min-h-11 items-center text-caption text-muted transition-colors hover:text-ink"
            >
              Contact
            </Link>
          </nav>
          <p className="text-caption text-subtle">Créé par Alex Kouassi</p>
        </div>
      </footer>
    </div>
  );
}
