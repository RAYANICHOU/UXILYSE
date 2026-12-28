/**
 * Mise en page commune des pages de contenu (méthode, checklist) : en-tête du site,
 * titre, texte lisible, appel discret à lancer un audit, puis pied de page.
 */
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { Header } from "@/components/lumen/header";
import { SiteFooter } from "@/components/lumen/site-footer";

export function ArticlePage({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-bg text-ink">
      <Header />
      <main className="mx-auto w-full max-w-2xl px-5 pb-16 pt-6 sm:px-8 sm:pb-24 sm:pt-14">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-4" /> Retour à l’audit
        </Link>
        <article className="mt-8 sm:mt-14">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-subtle">{eyebrow}</p>
          <h1 className="mt-5 text-display font-medium tracking-tight">{title}</h1>
          <p className="mt-5 text-body leading-relaxed text-muted">{intro}</p>
          <div className="mt-12 space-y-12">{children}</div>
        </article>
        <section className="mt-16 rounded-2xl bg-surface p-6 shadow-border sm:p-8">
          <h2 className="text-title font-medium tracking-tight">Testez-le sur votre site</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Collez une adresse et recevez un rapport UX et UI avec les points à corriger par
            priorité. Le compte est gratuit.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-pill bg-ink px-5 text-sm font-medium text-bg transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            Lancer un audit <ArrowRight className="size-4" />
          </Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

export function ArticleSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-title font-medium tracking-tight text-ink">{title}</h2>
      <div className="mt-4 space-y-4 text-body leading-relaxed text-muted">{children}</div>
    </section>
  );
}
