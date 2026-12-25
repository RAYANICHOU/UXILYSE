/**
 * Rapport partagé en lecture seule (/r/<jeton>).
 * Le jeton vient de src/lib/share.ts ; un lien désactivé affiche « introuvable ».
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Header } from "@/components/lumen/header";
import { Report } from "@/components/lumen/report";
import { Button } from "@/components/ui/button";
import { useAuditStore } from "@/lib/audit-store";
import { getSharedReport } from "@/lib/share";

export const Route = createFileRoute("/r/$token")({
  head: () => ({
    meta: [
      { title: "Rapport d’audit · Uxilyse" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: SharedReportPage,
});

function SharedReportPage() {
  const { token } = Route.useParams();
  const openRecord = useAuditStore((s) => s.openRecord);
  const reset = useAuditStore((s) => s.reset);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");

  useEffect(() => {
    let active = true;
    setState("loading");
    getSharedReport({ data: { token } })
      .then((record) => {
        if (!active) return;
        if (!record) {
          setState("missing");
          return;
        }
        openRecord(record);
        setState("ready");
      })
      .catch(() => {
        if (active) setState("missing");
      });
    return () => {
      active = false;
      reset();
    };
  }, [token, openRecord, reset]);

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <Header />
      {state === "loading" ? (
        <div className="mx-auto max-w-4xl px-5 pt-6 sm:px-8" aria-hidden="true">
          <div className="h-10 w-2/3 animate-pulse rounded-lg bg-wash" />
          <div className="mt-6 h-48 animate-pulse rounded-2xl bg-wash" />
        </div>
      ) : null}
      {state === "missing" ? (
        <main className="mx-auto max-w-xl px-5 pt-16 text-center sm:px-8">
          <h1 className="text-display font-medium tracking-tight text-ink">Rapport introuvable</h1>
          <p className="mt-3 text-muted">Ce lien n’existe pas ou a été désactivé par son auteur.</p>
          <Button asChild className="mt-6">
            <Link to="/">Analyser mon site</Link>
          </Button>
        </main>
      ) : null}
      {state === "ready" ? <Report readOnly /> : null}
    </div>
  );
}
