import { X } from "lucide-react";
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
  const target = images.length > 0 ? "Vos captures" : host || "Votre interface";
  const steps = images.length > 0 ? IMAGE_STEPS : URL_STEPS;
  const progress = progressAt(seconds);
  const activeIndex = steps.reduce(
    (found, step, index) => (progress >= step.from ? index : found),
    0,
  );
  const slow = seconds >= 45;

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-5rem)] w-full max-w-md flex-col items-center px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 text-center sm:min-h-[70dvh] sm:justify-center sm:py-16">
      <div className="flex w-full flex-1 flex-col items-center justify-center sm:flex-none">
        {/* Le symbole se trace, s'allume, puis s'efface : seul foyer visuel de l'écran. */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="lumen-enter size-20 overflow-visible text-ink"
        >
          <path
            className="analyze-trace"
            pathLength={1}
            d="M7 6v7.5a5 5 0 0 0 10 0v-3"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle className="analyze-dot" cx="17" cy="6" r="1.75" fill="var(--color-accent)" />
        </svg>

        <p className="lumen-enter-2 mt-9 max-w-full truncate text-caption text-subtle">{target}</p>

        <h2
          className="lumen-enter-2 mt-2 text-xl font-medium tracking-tight text-ink sm:text-2xl"
          role="status"
          aria-atomic="true"
        >
          <span key={activeIndex} className="analyze-step-in block">
            {steps[activeIndex].label}
          </span>
        </h2>

        <div
          className="lumen-enter-3 mt-7 h-0.5 w-40 overflow-hidden rounded-full bg-wash"
          role="progressbar"
          aria-label="Progression de l’analyse"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300 ease-linear"
            style={{ width: `${Math.max(4, progress)}%` }}
          />
        </div>
        <p className="lumen-enter-3 mt-3 text-caption tabular-nums text-subtle">
          Étape {activeIndex + 1} sur {steps.length} · {Math.floor(seconds)} s
        </p>

        <p
          className="lumen-enter-4 mt-8 max-w-xs text-sm leading-relaxed text-muted"
          aria-live="polite"
        >
          {slow
            ? "Un peu plus long que d’habitude : le site est volumineux ou le modèle IA très sollicité. Votre analyse continue."
            : "Comptez en général 20 à 40 secondes."}
        </p>
      </div>

      <div className="w-full max-w-xs pt-8 sm:pt-10">
        <Button
          type="button"
          variant="ghost"
          size="lg"
          onClick={() => {
            track("audit_cancelled", { seconds: Math.round(seconds) });
            reset();
          }}
          className="w-full text-muted hover:text-ink"
        >
          <X className="size-4" />
          Annuler l’analyse
        </Button>
      </div>
    </div>
  );
}
