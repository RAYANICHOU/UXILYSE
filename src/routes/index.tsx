/**
 * Point d'entrée de l'écran principal.
 * Si l'accueil est vide ou bloqué, vérifier ici la phase du store puis
 * descendre vers Landing, Analyzing ou Report selon l'écran concerné.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { Analyzing } from "@/components/lumen/analyzing";
import { Header } from "@/components/lumen/header";
import { Landing } from "@/components/lumen/landing";
import { Report } from "@/components/lumen/report";
import { useAuditStore } from "@/lib/audit-store";
import { track } from "@/lib/track";

export const Route = createFileRoute("/")({ component: Home });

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
      {phase === "analyzing" ? <Analyzing /> : null}
      {phase === "report" ? <Report /> : null}
    </div>
  );
}
