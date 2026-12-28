/**
 * Point d'entrée de l'écran principal.
 * Si l'accueil est vide ou bloqué, vérifier ici la phase du store puis
 * descendre vers Landing, Analyzing ou Report selon l'écran concerné.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { Analyzing } from "@/components/lumen/analyzing";
import { SiteFooter } from "@/components/lumen/site-footer";
import { Header } from "@/components/lumen/header";
import { Landing } from "@/components/lumen/landing";
import { Report } from "@/components/lumen/report";
import { useAuditStore } from "@/lib/audit-store";
import { pageHead, SITE_NAME, SITE_URL } from "@/lib/seo";
import { track } from "@/lib/track";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead({
      title: "Uxilyse · Audit UX et UI gratuit de votre site ou application",
      description:
        "Collez un lien ou déposez vos captures : Uxilyse analyse l'UX et l'UI de votre site et vous remet un score, les problèmes à corriger par priorité et des pistes concrètes.",
      path: "/",
      jsonLd: {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Organization",
            "@id": `${SITE_URL}/#organization`,
            name: SITE_NAME,
            url: SITE_URL,
            logo: `${SITE_URL}/favicon.svg`,
          },
          {
            "@type": "WebSite",
            "@id": `${SITE_URL}/#website`,
            url: SITE_URL,
            name: SITE_NAME,
            inLanguage: "fr-FR",
            publisher: { "@id": `${SITE_URL}/#organization` },
          },
          {
            "@type": "WebApplication",
            name: SITE_NAME,
            url: SITE_URL,
            applicationCategory: "DesignApplication",
            operatingSystem: "Web",
            inLanguage: "fr-FR",
            description:
              "Audit UX et UI d'un site ou d'une application à partir d'un lien ou de captures d'écran.",
            offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
          },
        ],
      },
    }),
  component: Home,
});

function Home() {
  const phase = useAuditStore((s) => s.phase);
  const hydrate = useAuditStore((s) => s.hydrate);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    track("visit");
  }, []);

  // Changement d'écran (analyse, rapport, accueil) : on repart toujours du haut de la page.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [phase]);

  return (
    <div
      className={`min-h-dvh bg-bg text-ink ${phase === "idle" ? "landing-grid-background" : ""}`}
    >
      <Header />
      {phase === "idle" ? <Landing /> : null}
      {phase === "idle" ? <SiteFooter /> : null}
      {phase === "analyzing" ? <Analyzing /> : null}
      {phase === "report" ? <Report /> : null}
    </div>
  );
}
