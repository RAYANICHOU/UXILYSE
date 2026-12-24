import { Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuditStore } from "@/lib/audit-store";

/** Étapes affichées pendant l'attente : elles rassurent sans promettre de durées précises. */
const URL_STEPS = [
  "Chargement des pages du site",
  "Lecture de la structure et des textes",
  "Analyse de l’interface par l’IA",
  "Rédaction des constats et des recommandations",
];
const IMAGE_STEPS = [
  "Préparation de vos captures",
  "Analyse visuelle de l’interface",
  "Rédaction des constats et des recommandations",
];
const STEP_SECONDS = 9;

export function Analyzing() {
  const url = useAuditStore((s) => s.url);
  const images = useAuditStore((s) => s.images);
  const engineMode = useAuditStore((s) => s.engineMode);
  const reset = useAuditStore((s) => s.reset);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const host = url
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "");
  const preview = images[0]?.previewUrl;
  const steps = images.length > 0 ? IMAGE_STEPS : URL_STEPS;
  const stepIndex = Math.min(steps.length - 1, Math.floor(elapsed / STEP_SECONDS));
  const slow = elapsed >= 45;

  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-lg flex-col items-center justify-center px-5 py-12 text-center sm:py-16">
      {preview ? (
        <img
          src={preview}
          alt=""
          className="lumen-enter mb-8 h-36 w-full max-w-64 rounded-lg object-cover shadow-border outline outline-1 -outline-offset-1 outline-ink/10 sm:mb-10 sm:h-40"
        />
      ) : (
        <div className="lumen-enter mb-8 w-full max-w-sm rounded-lg bg-surface px-4 py-3 text-left shadow-border sm:mb-10">
          <div className="mb-3 flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-wash" />
            <span className="size-2 rounded-full bg-wash" />
            <span className="size-2 rounded-full bg-wash" />
          </div>
          <p className="truncate text-caption text-muted">{host || "Interface"}</p>
          <div className="mt-4 space-y-2">
            <div className="h-2 w-2/3 rounded-full bg-wash" />
            <div className="h-2 w-full rounded-full bg-wash" />
            <div className="h-2 w-5/6 rounded-full bg-wash" />
          </div>
        </div>
      )}

      <p
        className="lumen-shimmer text-xl font-medium tracking-tight"
        role="status"
        aria-atomic="true"
      >
        {images.length > 0 ? "Analyse visuelle de vos captures" : "Analyse du site"}
      </p>

      <ol className="mt-5 w-full max-w-xs space-y-2 text-left" aria-label="Étapes de l’analyse">
        {steps.map((label, index) => {
          const state = index < stepIndex ? "done" : index === stepIndex ? "active" : "todo";
          return (
            <li
              key={label}
              aria-current={state === "active" ? "step" : undefined}
              className={`flex items-center gap-3 text-sm transition-colors ${
                state === "todo" ? "text-subtle" : state === "active" ? "text-ink" : "text-muted"
              }`}
            >
              <span
                aria-hidden="true"
                className={`size-2 shrink-0 rounded-full ${
                  state === "active"
                    ? "animate-pulse bg-accent"
                    : state === "done"
                      ? "bg-accent/60"
                      : "bg-wash"
                }`}
              />
              {label}
            </li>
          );
        })}
      </ol>

      <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted">
        {slow
          ? "Cela prend un peu plus de temps que d’habitude : le site est volumineux ou le modèle IA est très sollicité. Votre analyse continue."
          : "Comptez en général 20 à 40 secondes."}
      </p>

      <div className="mt-6 flex items-center gap-3">
        {engineMode === "ai" ? (
          <span className="inline-flex items-center gap-1.5 rounded-pill bg-surface px-3 py-1 text-caption font-medium text-ink shadow-border">
            <Sparkles className="size-3.5 text-subtle" />
            Analyse par IA
          </span>
        ) : null}
        <Button type="button" variant="ghost" size="sm" onClick={reset}>
          <X className="size-4" />
          Annuler
        </Button>
      </div>
    </div>
  );
}
