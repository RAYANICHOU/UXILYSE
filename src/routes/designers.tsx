import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Header } from "@/components/lumen/header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CONTACT_FORM_UNDER_MAINTENANCE,
  createContactRequest,
} from "@/lib/contact";

export const Route = createFileRoute("/designers")({
  component: ContactPage,
});

function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    try {
      const { notificationSent } = await createContactRequest({
        data: { name: name.trim(), email: email.trim(), message: message.trim() },
      });
      setName("");
      setEmail("");
      setMessage("");
      if (notificationSent) {
        toast.success("Votre message a bien été envoyé.");
      } else {
        toast.warning(
          "Votre message est enregistré dans notre espace de contact, mais l’alerte e-mail n’a pas été envoyée.",
        );
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible d'envoyer votre message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <Header />
      <main className="contact-page mx-auto max-w-2xl px-5 pb-24 pt-8 sm:px-8 sm:pt-14">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-4" /> Retour à l'audit
        </Link>
        <section className="mt-12 rounded-2xl bg-surface p-6 shadow-border sm:mt-16 sm:p-10">
          <p className="text-caption font-medium tracking-widest text-subtle">Contact</p>
          <h1 className="mt-4 text-display font-medium tracking-tight">Parlons de votre projet.</h1>
          {CONTACT_FORM_UNDER_MAINTENANCE ? (
            <p role="status" className="mt-4 max-w-lg text-body leading-relaxed text-muted">
              Le formulaire de contact est temporairement en maintenance. Merci de revenir bientôt.
            </p>
          ) : (
            <>
              <p className="mt-4 max-w-lg text-body leading-relaxed text-muted">
                Décrivez votre besoin. Votre message sera transmis directement à notre équipe.
              </p>

              <form className="mt-8 grid gap-5" onSubmit={(event) => void submit(event)}>
                <label className="grid gap-2 text-sm font-medium">
                  Votre nom
                  <Input
                    autoComplete="name"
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
                    className="w-full resize-y rounded-xl bg-bg px-4 py-3 text-sm text-ink shadow-border outline-none placeholder:text-subtle focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                  />
                </label>
                <Button type="submit" className="mt-1 w-full sm:w-fit" disabled={sending}>
                  {sending ? "Envoi…" : "Envoyer le message"}
                  <ArrowRight className="size-4" />
                </Button>
              </form>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
