import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuditStore } from "@/lib/audit-store";
import { track } from "@/lib/track";

type Step = { label: string; from: number };

/** `from` : part de progression (0-100) à partir de laquelle l'étape devient active. */
const URL_STEPS: Step[] = [
  { label: "Chargement des pages du site", from: 0 },
  { label: "Lecture de la structure et des textes", from: 20 },
  { label: "Analyse de l’interface par l’IA", from: 45 },
  { label: "Rédaction des constats", from: 72 },
];
const IMAGE_STEPS: Step[] = [
  { label: "Préparation de vos captures", from: 0 },
  { label: "Analyse visuelle de l’interface", from: 25 },
  { label: "Rédaction des constats", from: 70 },
];

/** Progression « honnête » : rapide au début, ralentit, ne touche jamais 100 % avant le résultat. */
function progressAt(seconds: number) {
  return Math.min(94, 100 * (1 - Math.exp(-seconds / 26)));
}

export function Analyzing() {
  const url = useAuditStore((s) => s.url);
  const images = useAuditStore((s) => s.images);
  const engineMode = useAuditStore((s) => s.engineMode);
  const reset = useAuditStore((s) => s.reset);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = performance.now();
    const timer = window.setInterval(() => {
      setSeconds((performance.now() - started) / 1000);
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  const host = url
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "");
  const preview = images[0]?.previewUrl;
  const steps = images.length > 0 ? IMAGE_STEPS : URL_STEPS;
  const progress = progressAt(seconds);
  const activeIndex = steps.reduce(
    (found, step, index) => (progress >= step.from ? index : found),
    0,
  );
  const slow = seconds >= 45;

  return (
    <div className="relative mx-auto flex min-h-[calc(100dvh-5rem)] w-full max-w-md flex-col items-center px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 text-center sm:min-h-[70dvh] sm:justify-center sm:py-16">
      <div
        aria-hidden="true"
        className="analyze-orb pointer-events-none absolute left-1/2 top-[8%] -z-10 size-72 -translate-x-1/2 rounded-full sm:size-96"
      />

      {/* Fenêtre « scannée » */}
      <div className="lumen-enter relative w-full max-w-sm overflow-hidden rounded-2xl bg-surface text-left shadow-border">
        <div className="flex items-center gap-2 border-b border-line/70 px-4 py-3">
          <span className="size-2 rounded-full bg-wash" />
          <span className="size-2 rounded-full bg-wash" />
          <span className="size-2 rounded-full bg-wash" />
          <span className="ml-2 min-w-0 flex-1 truncate rounded-pill bg-wash/70 px-3 py-1 text-caption text-muted">
            {preview ? "Vos captures" : host || "Interface"}
          </span>
        </div>

        <div className="relative">
          {preview ? (
            <img src={preview} alt="" className="h-44 w-full object-cover object-top sm:h-48" />
          ) : (
            <div className="space-y-3 p-4 sm:p-5">
              <div className="analyze-sheen relative h-20 overflow-hidden rounded-xl bg-wash" />
              <div className="space-y-2">
                <div className="analyze-sheen relative h-2.5 w-2/3 overflow-hidden rounded-full bg-wash" />
                <div className="analyze-sheen relative h-2.5 w-full overflow-hidden rounded-full bg-wash" />
                <div className="analyze-sheen relative h-2.5 w-5/6 overflow-hidden rounded-full bg-wash" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="analyze-sheen relative h-12 overflow-hidden rounded-lg bg-wash" />
                <div className="analyze-sheen relative h-12 overflow-hidden rounded-lg bg-wash" />
                <div className="analyze-sheen relative h-12 overflow-hidden rounded-lg bg-wash" />
              </div>
            </div>
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          ></div>
        </div>
      </div>

      {/* Titre et progression */}
      <h2
        className="lumen-enter-2 mt-8 text-xl font-medium tracking-tight text-ink sm:text-2xl"
        role="status"
        aria-atomic="true"
      >
        {images.length > 0 ? "Analyse de vos captures" : "Analyse du site en cours"}
      </h2>

      <div
        className="lumen-enter-3 mt-5 w-full max-w-xs"
        role="progressbar"
        aria-label="Progression de l’analyse"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
      >
        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-wash">
          <div
            className="analyze-sheen relative h-full overflow-hidden rounded-full bg-gradient-to-r from-accent/70 to-accent transition-[width] duration-300 ease-linear"
            style={{ width: `${Math.max(4, progress)}%` }}
          />
        </div>
        <p className="mt-2 text-caption tabular-nums text-subtle">
          {Math.floor(seconds)} s{engineMode === "ai" ? " · analyse par IA" : ""}
        </p>
      </div>

      {/* Étapes */}
      <ol
        className="lumen-enter-4 mt-6 w-full max-w-xs space-y-3 text-left"
        aria-label="Étapes de l’analyse"
      >
        {steps.map((step, index) => {
          const state = index < activeIndex ? "done" : index === activeIndex ? "active" : "todo";
          return (
            <li
              key={step.label}
              aria-current={state === "active" ? "step" : undefined}
              className={`flex items-center gap-3 text-sm transition-colors duration-500 ${
                state === "todo"
                  ? "text-subtle"
                  : state === "active"
                    ? "font-medium text-ink"
                    : "text-muted"
              }`}
            >
              <span className="grid size-6 shrink-0 place-items-center" aria-hidden="true">
                {state === "done" ? (
                  <span className="analyze-pop grid size-5 place-items-center rounded-full bg-accent text-bg">
                    <Check className="size-3" strokeWidth={3.5} />
                  </span>
                ) : state === "active" ? (
                  <span className="analyze-spinner size-5 rounded-full" />
                ) : (
                  <span className="size-2 rounded-full bg-line" />
                )}
              </span>
              <span key={state} className={state === "active" ? "analyze-step-in" : undefined}>
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>

      <p className="mt-6 max-w-xs text-sm leading-relaxed text-muted" aria-live="polite">
        {slow
          ? "Un peu plus long que d’habitude : le site est volumineux ou le modèle IA très sollicité. Votre analyse continue."
          : "Comptez en général 20 à 40 secondes."}
      </p>
      <p className="mt-3 max-w-xs text-caption leading-relaxed text-subtle">
        Vous allez obtenir : un score sur 100, des constats priorisés avec preuves et un plan
        d’action. Gardez cet onglet ouvert.
      </p>

      {/* Annuler : bien visible, large sur mobile */}
      <div className="mt-auto w-full max-w-xs pt-8 sm:mt-8 sm:pt-0">
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={() => {
            track("audit_cancelled", { seconds: Math.round(seconds) });
            reset();
          }}
          className="w-full border border-line"
        >
          <X className="size-4" />
          Annuler l’analyse
        </Button>
      </div>
    </div>
  );
}
