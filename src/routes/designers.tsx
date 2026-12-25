import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Header } from "@/components/lumen/header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createContactRequest, getContactFormStatus } from "@/lib/contact";
import { pageHead } from "@/lib/seo";
import { track } from "@/lib/track";

type ContactSearch = { url?: string; score?: number; critical?: number; from?: string };

export const Route = createFileRoute("/designers")({
  head: () =>
    pageHead({
      title: "Être accompagné par un designer UX · Uxilyse",
      description:
        "Faites corriger les points relevés par votre audit : décrivez votre projet et un designer UX vous recontacte.",
      path: "/designers",
    }),
  validateSearch: (search: Record<string, unknown>): ContactSearch => ({
    url: typeof search.url === "string" ? search.url.slice(0, 200) : undefined,
    score:
      typeof search.score === "number" && search.score >= 0 && search.score <= 100
        ? Math.round(search.score)
        : undefined,
    critical:
      typeof search.critical === "number" && search.critical >= 0 && search.critical <= 50
        ? Math.round(search.critical)
        : undefined,
    from: typeof search.from === "string" ? search.from.slice(0, 30) : undefined,
  }),
  component: ContactPage,
});

/** Message de départ quand le visiteur arrive depuis un rapport : il n'a plus qu'à l'envoyer. */
function prefilledMessage({ url, score, critical }: ContactSearch) {
  if (!url) return "";
  const critique =
    critical && critical > 0
      ? `, dont ${critical} ${critical > 1 ? "problèmes critiques" : "problème critique"}`
      : "";
  const resultat = score !== undefined ? ` (score ${score}/100${critique})` : "";
  return `Bonjour, j’ai fait auditer ${url} avec Uxilyse${resultat}. J’aimerais être accompagné pour corriger les points prioritaires.`;
}

function ContactPage() {
  const search = Route.useSearch();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [contactFormEnabled, setContactFormEnabled] = useState<boolean | null>(null);
  const [contactStatusUnavailable, setContactStatusUnavailable] = useState(false);

  useEffect(() => {
    const initial = prefilledMessage(search);
    if (initial) setMessage((current) => current || initial);
    // Seule l'arrivée sur la page préremplit : les modifications du visiteur priment ensuite.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;
    void getContactFormStatus()
      .then(({ enabled }) => {
        if (active) setContactFormEnabled(enabled);
      })
      .catch(() => {
        if (active) {
          setContactFormEnabled(false);
          setContactStatusUnavailable(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    try {
      await createContactRequest({
        data: { name: name.trim(), email: email.trim(), message: message.trim() },
      });
      setName("");
      setEmail("");
      setMessage("");
      track("contact_sent", { from: search.from ?? "direct" });
      toast.success("Votre message a bien été envoyé.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible d'envoyer votre message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <Header />
      <main className="contact-page mx-auto max-w-2xl px-5 pb-[max(4rem,calc(1.5rem+env(safe-area-inset-bottom)))] pt-6 sm:px-8 sm:pb-24 sm:pt-14">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-4" /> Retour à l'audit
        </Link>
        <section className="mt-8 rounded-2xl bg-surface p-6 shadow-border sm:mt-16 sm:p-10">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-subtle">Contact</p>
          <h1 className="mt-5 text-display font-medium tracking-tight">Parlons de votre projet.</h1>
          {contactFormEnabled === null ? (
            <p role="status" className="mt-4 max-w-lg text-body leading-relaxed text-muted">
              Vérification de la disponibilité du formulaire…
            </p>
          ) : !contactFormEnabled ? (
            <p role="status" className="mt-4 max-w-lg text-body leading-relaxed text-muted">
              {contactStatusUnavailable
                ? "Le formulaire est temporairement indisponible. Merci de réessayer plus tard."
                : "Le formulaire de contact est temporairement en maintenance. Merci de revenir bientôt."}
            </p>
          ) : (
            <>
              <p className="mt-4 max-w-lg text-body leading-relaxed text-muted">
                Décrivez votre besoin. Votre message sera transmis directement à notre équipe.
              </p>

              <form className="mt-10 grid gap-6" onSubmit={(event) => void submit(event)}>
                <label className="grid gap-2 text-sm font-medium">
                  Votre nom
                  <Input
                    autoComplete="name"
                    autoCapitalize="words"
                    enterKeyHint="next"
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Alex Kouassi"
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Votre adresse e-mail
                  <Input
                    type="email"
                    inputMode="email"
                    autoCapitalize="off"
                    enterKeyHint="next"
                    autoComplete="email"
                    required
                    maxLength={320}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="vous@exemple.com"
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium">
                  Votre message
                  <textarea
                    required
                    minLength={10}
                    maxLength={3000}
                    rows={6}
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    placeholder="Parlez-nous de votre projet et de vos besoins…"
                    className="w-full resize-y rounded-xl bg-bg px-4 py-3 text-base text-ink shadow-border sm:text-sm outline-none placeholder:text-subtle focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                  />
                </label>
                <Button type="submit" size="lg" className="mt-1 w-full sm:w-fit" loading={sending}>
                  {sending ? "Envoi…" : "Envoyer le message"}
                  <ArrowRight className="size-4 transition-transform duration-200 [@media(hover:hover)]:group-hover/btn:translate-x-0.5" />
                </Button>
              </form>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
