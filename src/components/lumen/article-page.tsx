/**
 * Mise en page commune des pages de contenu (guide, heuristiques, checklist).
 * Parti pris : beaucoup d'air, de grands titres, des filets fins plutôt que des cartes,
 * une colonne de lecture étroite. Le sommaire et l'appel à l'audit restent discrets.
 */
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { Header } from "@/components/lumen/header";
import { SiteFooter } from "@/components/lumen/site-footer";

export type RelatedLink = {
  to: "/audit-ux" | "/checklist-ux-mobile" | "/heuristiques-nielsen";
  label: string;
  hint: string;
};

export type TocItem = { id: string; title: string };

export function ArticlePage({
  eyebrow,
  title,
  intro,
  updated,
  toc,
  related,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  /** Date de dernière mise à jour affichée, par exemple « 28 décembre 2026 ». */
  updated?: string;
  toc?: TocItem[];
  related?: RelatedLink[];
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-bg text-ink">
      <Header />
      <main className="mx-auto w-full max-w-[42rem] px-6 pb-20 pt-6 sm:pb-28 sm:pt-14">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="size-4" /> Retour à l’audit
        </Link>

        <header className="mt-6 sm:mt-12">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-subtle">{eyebrow}</p>
          <h1 className="mt-6 text-[clamp(2.25rem,1.6rem+3vw,3.5rem)] font-medium leading-[1.05] tracking-[-0.03em]">
            {title}
          </h1>
          <p className="mt-7 max-w-xl text-[1.1875rem] leading-[1.6] text-muted">{intro}</p>
          {updated ? (
            <p className="mt-7 text-caption text-subtle">Mis à jour le {updated}</p>
          ) : null}
        </header>

        {toc && toc.length > 0 ? (
          <nav aria-label="Sommaire" className="mt-14 border-t border-line/60 pt-6">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-subtle">Sommaire</p>
            <ol className="mt-4 grid gap-x-8 sm:grid-cols-2">
              {toc.map((item, index) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="flex min-h-11 items-baseline gap-3 py-2 text-sm text-muted transition-colors hover:text-ink"
                  >
                    <span className="w-5 shrink-0 tabular-nums text-subtle">{index + 1}</span>
                    {item.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}

        <article className="mt-14 space-y-16 sm:mt-16 sm:space-y-20">{children}</article>

        {related && related.length > 0 ? (
          <nav aria-label="À lire aussi" className="mt-20 sm:mt-24">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-subtle">
              À lire aussi
            </p>
            <ul className="mt-5 divide-y divide-line/60 border-y border-line/60">
              {related.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="group flex min-h-16 items-center justify-between gap-6 py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <span>
                      <span className="block text-[1.0625rem] font-medium text-ink">
                        {item.label}
                      </span>
                      <span className="mt-1 block text-sm text-muted">{item.hint}</span>
                    </span>
                    <ArrowRight
                      className="size-4 shrink-0 text-subtle transition-transform duration-200 group-hover:translate-x-1 group-hover:text-ink"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        <section className="mt-20 sm:mt-24">
          <h2 className="text-[1.75rem] font-medium leading-tight tracking-[-0.02em]">
            Testez-le sur votre site.
          </h2>
          <p className="mt-3 max-w-md text-body leading-relaxed text-muted">
            Collez une adresse et recevez un rapport UX et UI avec les points à corriger par
            priorité. Le compte est gratuit.
          </p>
          <Link
            to="/"
            className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-pill bg-ink px-6 text-sm font-medium text-bg transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            Lancer un audit <ArrowRight className="size-4" />
          </Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

export function ArticleSection({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-line/60 pt-10">
      <h2 className="text-[1.5rem] font-medium leading-snug tracking-[-0.02em] text-ink">
        {title}
      </h2>
      <div className="mt-5 space-y-5 text-[1.0625rem] leading-[1.7] text-muted">{children}</div>
    </section>
  );
}

/** Liste à filets fins, sans cadre ni fond : le contenu respire. */
export const RULED_LIST = "divide-y divide-line/60 border-y border-line/60";
