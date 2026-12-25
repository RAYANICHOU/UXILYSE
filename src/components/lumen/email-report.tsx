/**
 * Carte « Recevoir ce rapport par e-mail » (sans compte).
 * Envoie le score, les priorités et un lien vers le rapport complet ; le consentement à être recontacté est facultatif.
 */
import { Check, Copy, Mail } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { emailReport } from "@/lib/report-email";
import { track } from "@/lib/track";

type Outcome = { status: "sent" | "saved" | "failed"; link: string; email: string };

export function EmailReportCard({
  auditId,
  defaultEmail = "",
}: {
  auditId: string;
  defaultEmail?: string;
}) {
  const [email, setEmail] = useState(defaultEmail);
  const [followUp, setFollowUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const result = await emailReport({ data: { auditId, email: email.trim(), followUp } });
      track("report_emailed", { status: result.status });
      setOutcome({ status: result.status, link: result.link, email: email.trim() });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Envoi impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  async function copyLink(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Lien copié");
    } catch {
      toast.error("Impossible de copier le lien");
    }
  }

  if (outcome) {
    return (
      <section className="no-print pop-in mt-10 rounded-2xl border border-line/70 bg-surface p-5 shadow-border sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-praise/10 text-praise">
            <Check className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-title font-medium tracking-tight text-ink">
              {outcome.status === "sent" ? "Rapport envoyé" : "Adresse enregistrée"}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {outcome.status === "sent"
                ? `Vérifiez votre boîte de réception à l’adresse ${outcome.email} (et les courriers indésirables).`
                : "L’envoi par e-mail n’est pas disponible pour le moment. Gardez ce lien : il ouvre votre rapport complet."}
            </p>
            {outcome.status !== "sent" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3 gap-1.5"
                onClick={() => void copyLink(outcome.link)}
              >
                <Copy className="size-3.5" />
                Copier le lien du rapport
              </Button>
            ) : null}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="no-print mt-10 rounded-2xl border border-line/70 bg-surface p-5 shadow-border sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-wash text-accent">
          <Mail className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-title font-medium tracking-tight text-ink">
            Recevez ce rapport par e-mail
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Retrouvez le score, vos priorités et le lien du rapport complet, sans créer de compte.
          </p>
        </div>
      </div>
      <form onSubmit={(event) => void submit(event)} className="mt-4 grid gap-3">
        <label className="sr-only" htmlFor="report-email">
          Votre adresse e-mail
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="report-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="vous@exemple.fr"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            enterKeyHint="send"
            required
            className="sm:flex-1"
          />
          <Button
            type="submit"
            size="lg"
            loading={busy}
            disabled={email.trim() === ""}
            className="sm:shrink-0"
          >
            {busy ? "Envoi…" : "Envoyer le rapport"}
          </Button>
        </div>
        <label className="flex min-h-11 items-start gap-3 text-sm leading-snug text-muted">
          <input
            type="checkbox"
            checked={followUp}
            onChange={(event) => setFollowUp(event.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-[var(--color-accent)]"
          />
          <span>
            J’accepte d’être recontacté(e) par Uxilyse au sujet de l’évolution de mon site
            (facultatif, désinscription à tout moment).
          </span>
        </label>
      </form>
    </section>
  );
}
