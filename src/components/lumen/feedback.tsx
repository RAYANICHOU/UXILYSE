/**
 * Avis des utilisateurs : étoiles, carte en bas du rapport (qualité du rapport)
 * et panneau de satisfaction globale (proposé rarement, voir feedback-rules.ts).
 */
import { Check, Star } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { submitFeedback } from "@/lib/feedback";

const LABELS = ["Décevant", "Moyen", "Correct", "Bien", "Excellent"];

function StarRating({ value, onChange }: { value: number; onChange: (rating: number) => void }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div
      role="radiogroup"
      aria-label="Note sur 5"
      className="flex items-center gap-1"
      onMouseLeave={() => setHover(0)}
    >
      {[1, 2, 3, 4, 5].map((rating) => (
        <button
          key={rating}
          type="button"
          role="radio"
          aria-checked={value === rating}
          aria-label={`${rating} sur 5 : ${LABELS[rating - 1]}`}
          onClick={() => onChange(rating)}
          onMouseEnter={() => setHover(rating)}
          className="grid size-11 place-items-center rounded-full transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Star
            className={`size-7 transition-colors ${
              rating <= shown ? "fill-[#f5b301] text-[#f5b301]" : "text-subtle"
            }`}
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </button>
      ))}
      <span className="ml-2 min-w-20 text-caption text-muted" aria-live="polite">
        {shown ? LABELS[shown - 1] : ""}
      </span>
    </div>
  );
}

function CommentField({
  rating,
  value,
  onChange,
}: {
  rating: number;
  value: string;
  onChange: (value: string) => void;
}) {
  if (rating === 0) return null;
  return (
    <label className="rise-in mt-3 grid gap-2 text-sm font-medium text-ink">
      {rating <= 3 ? "Qu'est-ce qui manquait ?" : "Un mot à ajouter ? (facultatif)"}
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={1000}
        rows={3}
        className="w-full resize-none rounded-xl border border-[var(--field-border)] bg-bg px-3 py-2 text-[0.9375rem] font-normal text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      />
    </label>
  );
}

const storageKey = (auditId: string) => `uxilyse-feedback-${auditId}`;

function alreadyAnswered(auditId: string) {
  try {
    return window.localStorage.getItem(storageKey(auditId)) === "1";
  } catch {
    return false;
  }
}

/** Carte en bas du rapport : ce rapport a-t-il été utile ? Une réponse par rapport. */
export function ReportFeedbackCard({ auditId }: { auditId: string }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(() => alreadyAnswered(auditId));

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || rating === 0) return;
    setBusy(true);
    try {
      await submitFeedback({ data: { kind: "report", auditId, rating, comment } });
      try {
        window.localStorage.setItem(storageKey(auditId), "1");
      } catch {
        /* le stockage peut être indisponible */
      }
      setDone(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Envoi impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section className="no-print mt-10 flex items-center gap-3 rounded-2xl border border-line/70 bg-surface p-5 shadow-border">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-praise/10 text-praise">
          <Check className="size-4" aria-hidden="true" />
        </span>
        <p className="text-sm text-ink">
          Merci pour votre avis, il nous aide à améliorer l'analyse.
        </p>
      </section>
    );
  }

  return (
    <form
      onSubmit={send}
      className="no-print mt-10 rounded-2xl border border-line/70 bg-surface p-5 shadow-border sm:p-6"
    >
      <h2 className="text-title font-medium tracking-tight text-ink">
        Ce rapport vous a-t-il été utile ?
      </h2>
      <div className="mt-2">
        <StarRating value={rating} onChange={setRating} />
      </div>
      <CommentField rating={rating} value={comment} onChange={setComment} />
      {rating > 0 ? (
        <Button type="submit" size="sm" disabled={busy} className="mt-4">
          {busy ? "Envoi…" : "Envoyer mon avis"}
        </Button>
      ) : null}
    </form>
  );
}

/** Panneau de satisfaction globale : glisse depuis le bas, se ferme avec « Plus tard ». */
export function GlobalFeedbackSheet({ onClose }: { onClose: () => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  async function answer(dismissed: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      await submitFeedback({
        data: dismissed
          ? { kind: "global", dismissed: true, comment: "" }
          : { kind: "global", dismissed: false, rating, comment },
      });
      if (!dismissed) toast.success("Merci pour votre avis");
    } catch {
      /* un avis perdu ne doit jamais gêner la lecture du rapport */
    } finally {
      setBusy(false);
      onClose();
    }
  }

  return (
    <div className="no-print fixed inset-x-0 bottom-0 z-50 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:right-6 sm:max-w-sm sm:px-0 sm:pb-6">
      <form
        role="dialog"
        aria-label="Votre avis sur Uxilyse"
        onSubmit={(event) => {
          event.preventDefault();
          if (rating > 0) void answer(false);
        }}
        className="pop-in rounded-3xl border border-line/70 bg-bg p-5 shadow-[var(--shadow-soft)]"
      >
        <h2 className="text-title font-medium tracking-tight text-ink">
          Que pensez-vous d'Uxilyse ?
        </h2>
        <p className="mt-1 text-sm text-muted">
          Vous avez déjà fait plusieurs audits : votre avis compte.
        </p>
        <div className="mt-3">
          <StarRating value={rating} onChange={setRating} />
        </div>
        <CommentField rating={rating} value={comment} onChange={setComment} />
        <div className="mt-4 flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => void answer(true)}>
            Plus tard
          </Button>
          <Button type="submit" size="sm" disabled={busy || rating === 0}>
            Envoyer
          </Button>
        </div>
      </form>
    </div>
  );
}
