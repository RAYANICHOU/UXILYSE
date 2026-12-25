import { Check, ChevronDown, Copy, Download, Link2, MapPin, Share2 } from "lucide-react";
import { memo, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { EmailReportCard } from "@/components/lumen/email-report";
import { ScoreRing } from "@/components/lumen/score-ring";
import { LumenMark } from "@/components/lumen/mark";
import { Button } from "@/components/ui/button";
import {
  SCORE_KEYS,
  SCORE_LABELS,
  SEVERITY_LABELS,
  type AuditReport,
  type FindingSeverity,
} from "@/lib/audit-types";
import { groupFindingsByTheme, prioritizeFindings } from "@/lib/audit-report-quality";
import { useAccountStore } from "@/lib/account-store";
import { useAuditStore } from "@/lib/audit-store";
import { createShareLink, revokeShareLink } from "@/lib/share";
import { haptic } from "@/lib/haptic";
import { track } from "@/lib/track";
import { cn } from "@/lib/utils";

const SEVERITY_CLASS: Record<FindingSeverity, string> = {
  critical: "bg-critical/10 text-critical",
  major: "bg-major/10 text-major",
  minor: "bg-wash text-muted",
  praise: "bg-praise/10 text-praise",
};

const CONFIDENCE_LABELS = {
  high: "Confiance élevée",
  medium: "Confiance moyenne",
  low: "Confiance faible",
} as const;

const EFFORT_LABELS = {
  low: "Effort faible",
  medium: "Effort moyen",
  high: "Effort élevé",
} as const;

const EVIDENCE_SOURCE_LABELS = {
  page_text: "Extrait de la page",
  objective_fact: "Indice observé",
  screenshot: "Capture de l’interface",
} as const;

/** Le modèle renvoie parfois « low / medium / high » à la place d'une vraie proposition. */
const EFFORT_WORD = /^(low|medium|high|faible|moyen|moyenne|élevé|élevée|eleve)$/i;

function distinctImprovement(finding: { improvement?: string; recommendation?: string }) {
  const value = finding.improvement?.trim();
  if (!value || value === finding.recommendation || EFFORT_WORD.test(value)) return "";
  return value;
}

function normalizeDisplayedCategory(category: string) {
  const normalized = category.trim().toLowerCase();
  if (normalized === "ux/ui" || normalized === "ux" || normalized === "expérience utilisateur") {
    return "Expérience utilisateur";
  }
  if (normalized === "ui/ux" || normalized === "ui" || normalized === "interface utilisateur") {
    return "Design visuel";
  }
  return category;
}

function formatReport(url: string | undefined, createdAt: number) {
  const date = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(createdAt);
  const host = url?.replace(/^https?:\/\//, "");
  return { date, host };
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function clipboardCell(value: string) {
  return value.replaceAll("\t", " ").replaceAll(/\r?\n/g, " / ");
}

function toClipboardContent(url: string | undefined, report: AuditReport) {
  const findings = groupFindingsByTheme(report.findings).flatMap((group) =>
    group.findings.map(({ finding }) => finding),
  );
  const sections: { title: string; headers: string[]; rows: string[][] }[] = [
    {
      title: "Scores",
      headers: ["Critère", "Score"],
      rows: SCORE_KEYS.map((key) => [SCORE_LABELS[key], `${report.scores[key]}/100`]),
    },
    {
      title: "Constats",
      headers: [
        "Sévérité",
        "Confiance",
        "Effort",
        "Catégorie",
        "Constat",
        "Emplacement",
        "Problème",
        "Preuve",
        "Observation",
        "Pourquoi",
        "Impact",
        "Recommandation",
        "Amélioration proposée",
      ],
      rows: [
        ...findings.map((item) => [
          SEVERITY_LABELS[item.severity],
          item.confidence ? CONFIDENCE_LABELS[item.confidence] : "",
          item.effort ? EFFORT_LABELS[item.effort] : "",
          normalizeDisplayedCategory(item.category),
          item.title,
          item.location ?? "",
          item.problem,
          (item.evidence ?? [])
            .map(
              (evidence) =>
                `${EVIDENCE_SOURCE_LABELS[evidence.source]} · ${evidence.reference} · ${evidence.excerpt}`,
            )
            .join(" / "),
          item.observation,
          item.why,
          item.impact,
          item.recommendation,
          distinctImprovement(item),
        ]),
      ],
    },
    {
      title: "Plan d’action priorisé",
      headers: ["#", "Action"],
      rows: report.quickWins.map((item, index) => [String(index + 1), item]),
    },
  ];
  if (report.strengths.length > 0) {
    sections.push({
      title: "Points forts",
      headers: ["Point fort"],
      rows: report.strengths.map((item) => [item]),
    });
  }
  if ((report.nonVerified ?? []).length > 0) {
    sections.push({
      title: "Non vérifié",
      headers: ["Élément"],
      rows: report.nonVerified.map((item) => [item]),
    });
  }
  const metadata = [
    `Uxilyse — ${report.productName} · ${report.score}/100`,
    url ?? "Captures d'écran",
    report.verdict,
    report.summary,
  ];
  const text = [
    ...metadata,
    ...sections.flatMap(({ title, headers, rows }) => [
      "",
      title,
      headers.join("\t"),
      ...rows.map((row) => row.map(clipboardCell).join("\t")),
    ]),
  ].join("\n");
  const html = [
    `<h2>${escapeHtml(metadata[0])}</h2>`,
    `<p>${escapeHtml(metadata[1])}</p>`,
    `<p><strong>${escapeHtml(metadata[2])}</strong></p>`,
    `<p>${escapeHtml(metadata[3])}</p>`,
    ...sections.map(
      ({ title, headers, rows }) =>
        `<h3>${escapeHtml(title)}</h3><table border="1" cellpadding="6" cellspacing="0"><thead><tr>${headers
          .map((header) => `<th>${escapeHtml(header)}</th>`)
          .join("")}</tr></thead><tbody>${rows
          .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`,
    ),
  ].join("");
  return { text, html };
}

const FindingCard = memo(function FindingCard({
  finding,
  index,
}: {
  finding: import("@/lib/audit-types").AuditFinding;
  index: number;
}) {
  return (
    <li className="report-finding rounded-xl border border-line/70 bg-surface p-5 shadow-border sm:p-6">
      <div className="flex items-start gap-3 sm:gap-4">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-wash text-caption font-medium tabular-nums text-muted sm:size-8 sm:text-sm">
          {String(index + 1).padStart(2, "0")}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "finding-pill rounded-full px-2.5 py-1 text-xs font-medium",
                SEVERITY_CLASS[finding.severity],
              )}
            >
              {SEVERITY_LABELS[finding.severity]}
            </span>
            {finding.confidence ? (
              <span className="rounded-full bg-wash px-2.5 py-1 text-xs font-medium text-muted">
                {CONFIDENCE_LABELS[finding.confidence]}
              </span>
            ) : null}
            {finding.effort ? (
              <span className="rounded-full bg-wash px-2.5 py-1 text-xs font-medium text-muted">
                {EFFORT_LABELS[finding.effort]}
              </span>
            ) : null}
          </div>
          <h3 className="mt-4 text-title font-medium tracking-tight text-ink">{finding.title}</h3>

          {finding.location ? (
            <p className="mt-3 inline-flex items-center gap-1.5 text-caption text-subtle">
              <MapPin className="size-3.5" />
              {finding.location}
            </p>
          ) : null}

          {finding.problem ? (
            <p className="mt-4 text-[0.9375rem] leading-relaxed text-muted">{finding.problem}</p>
          ) : null}
          {finding.impact ? (
            <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted">
              <span className="font-medium text-ink">Impact utilisateur · </span>
              {finding.impact}
            </p>
          ) : null}

          {(finding.evidence ?? []).length > 0 ? (
            <div className="mt-5 rounded-lg bg-wash/55 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-subtle">Preuve</p>
              <ul className="mt-2 space-y-3">
                {(finding.evidence ?? []).map((evidence, evidenceIndex) => (
                  <li
                    key={`${evidence.reference}-${evidenceIndex}`}
                    className="text-[0.9375rem] leading-relaxed text-muted"
                  >
                    <span className="font-medium text-ink">
                      {EVIDENCE_SOURCE_LABELS[evidence.source]} · {evidence.reference}
                    </span>
                    <span className="block">{evidence.excerpt}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {finding.recommendation ? (
            <div className="mt-5 rounded-lg border-l-2 border-accent bg-wash/55 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-subtle">
                Recommandation
              </p>
              <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink">
                {finding.recommendation}
              </p>
            </div>
          ) : null}

          <details className="group mt-5 border-t border-line/70 pt-2">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-muted marker:hidden hover:text-ink [&::-webkit-details-marker]:hidden">
              Comprendre ce constat
              <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-4 pb-1 pt-3">
              {finding.observation ? (
                <p className="text-[0.9375rem] leading-relaxed text-muted">
                  <span className="font-medium text-ink">Observation · </span>
                  {finding.observation}
                </p>
              ) : null}
              {finding.why ? (
                <p className="text-[0.9375rem] leading-relaxed text-muted">
                  <span className="font-medium text-ink">Pourquoi · </span>
                  {finding.why}
                </p>
              ) : null}
              {distinctImprovement(finding) ? (
                <p className="text-[0.9375rem] leading-relaxed text-muted">
                  <span className="font-medium text-ink">Amélioration proposée · </span>
                  {distinctImprovement(finding)}
                </p>
              ) : null}
            </div>
          </details>
        </div>
      </div>
    </li>
  );
});

export function Report({ readOnly = false }: { readOnly?: boolean }) {
  const current = useAuditStore((s) => s.current);
  const account = useAccountStore((s) => s.user);
  const accountLoaded = useAccountStore((s) => s.loaded);
  const [sharing, setSharing] = useState(false);
  const screenshotUrl = useAuditStore((s) => s.screenshotUrl);
  const [copied, setCopied] = useState(false);
  const [scoresOpen, setScoresOpen] = useState(false);

  useEffect(() => {
    setScoresOpen(false);
  }, [current?.id]);

  // Mesure : rapport consulté, puis lu jusqu'en bas (une seule fois par rapport affiché).
  const currentId = current?.id;
  const currentScore = current?.report.score;
  useEffect(() => {
    if (!currentId) return;
    track(readOnly ? "shared_report_viewed" : "report_viewed", { score: currentScore ?? 0 });
    const end = document.getElementById("report-end");
    if (!end || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        track("report_read_end", { shared: readOnly });
        observer.disconnect();
      }
    });
    observer.observe(end);
    return () => observer.disconnect();
  }, [currentId, currentScore, readOnly]);

  if (!current) return null;
  const { report, url, createdAt, site } = current;
  const hasSite = !!(site && site.pages.length > 1);
  const ordered = prioritizeFindings(
    report.findings
      .filter((finding) => finding.severity !== "praise")
      .map((finding) => ({
        ...finding,
        category: normalizeDisplayedCategory(finding.category),
      }))
      .slice(0, 5),
  );
  const findingGroups = groupFindingsByTheme(ordered);
  const { date, host } = formatReport(url, createdAt);
  const desktopPreview = screenshotUrl;
  const copiedReport = { ...report, findings: ordered };
  const canShare = !readOnly && Boolean(current.serverId);
  const criticalCount = ordered.filter((finding) => finding.severity === "critical").length;
  const contactSearch = {
    url: host,
    score: report.score,
    critical: criticalCount,
    from: readOnly ? "rapport-partage" : "rapport",
  };
  async function copy() {
    const { text, html } = toClipboardContent(url, copiedReport);
    try {
      if (navigator.clipboard.write && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([text], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(text);
      }
      setCopied(true);
      haptic();
      toast.success("Rapport copié");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Impossible de copier");
    }
  }

  async function share() {
    const auditId = current?.serverId;
    if (!auditId || sharing) return;
    setSharing(true);
    try {
      const { token } = await createShareLink({ data: { auditId } });
      const link = `${window.location.origin}/r/${token}`;
      let shared = false;
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        try {
          await navigator.share({ title: report.productName, url: link });
          shared = true;
        } catch {
          // Partage annulé : on retombe sur la copie du lien.
        }
      }
      if (!shared) await navigator.clipboard.writeText(link);
      track("share_created");
      haptic();
      toast.success(shared ? "Lien créé" : "Lien copié", {
        description: "Toute personne qui a ce lien peut lire ce rapport.",
        action: {
          label: "Désactiver",
          onClick: () => {
            void revokeShareLink({ data: { auditId } })
              .then(() => toast.success("Le lien ne fonctionne plus"))
              .catch(() => toast.error("Impossible de désactiver le lien"));
          },
        },
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de créer le lien");
    } finally {
      setSharing(false);
    }
  }

  async function exportPdf() {
    track("report_exported", { kind: "pdf" });
    await document.fonts.ready;
    window.requestAnimationFrame(() => window.print());
  }

  return (
    <main className="report-document mx-auto max-w-4xl px-5 pb-36 pt-4 sm:px-8 sm:pb-24">
      <article className="pdf-report" aria-label="Rapport d’audit au format PDF">
        <header className="pdf-header">
          <div className="pdf-brand">
            <LumenMark className="size-8" />
            <span>Uxilyse</span>
          </div>
          <div className="pdf-header-meta">
            <span>Rapport d’audit UX/UI</span>
            <span>{date}</span>
          </div>
        </header>

        <section className="pdf-overview">
          <div className="pdf-overview-main">
            <p className="pdf-eyebrow">Synthèse de l’audit</p>
            <h1>{report.productName}</h1>
            <p className="pdf-source">
              {host ?? "Audit sur captures"}
              {hasSite ? ` · ${site.pages.length} pages analysées` : null}
            </p>
            <div className="pdf-verdict">
              <p className="pdf-eyebrow">Verdict</p>
              <h2>{report.verdict}</h2>
              <p>{report.summary}</p>
            </div>
          </div>
          <aside className="pdf-score-card">
            <p className="pdf-eyebrow">Score global</p>
            <p className="pdf-score-value">
              {report.score}
              <span>/100</span>
            </p>
            <div
              className="pdf-score-meter"
              role="img"
              aria-label={`Score global : ${report.score} sur 100`}
            >
              <span style={{ width: `${report.score}%` }} />
            </div>
            <p className="pdf-score-caption">
              {ordered.length} {ordered.length === 1 ? "constat" : "constats"} identifiés
            </p>
          </aside>
        </section>

        {desktopPreview ? (
          <figure className="pdf-preview">
            <figcaption>Aperçu de l’interface analysée</figcaption>
            <img src={desktopPreview} alt={`Capture de ${report.productName}`} />
          </figure>
        ) : null}

        <section className="pdf-score-breakdown">
          <div className="pdf-section-heading">
            <p className="pdf-eyebrow">Évaluation</p>
            <h2>Le détail des scores</h2>
          </div>
          <ul>
            {SCORE_KEYS.map((key) => (
              <li key={key}>
                <span>{SCORE_LABELS[key]}</span>
                <strong>
                  {report.scores[key]}
                  <small>/100</small>
                </strong>
              </li>
            ))}
          </ul>
        </section>

        <section className="pdf-findings">
          <div className="pdf-section-heading">
            <p className="pdf-eyebrow">Analyse détaillée · {ordered.length} constats</p>
            <h2>Constats et recommandations</h2>
          </div>
          {ordered.length > 0 ? (
            <div className="space-y-5">
              {findingGroups.map((group) => (
                <div key={group.category} className="pdf-finding-theme">
                  <h3 className="pdf-eyebrow">{group.category}</h3>
                  <ol>
                    {group.findings.map(({ finding, index }) => (
                      <li
                        key={`${finding.category}-${finding.title}-${index}`}
                        className="pdf-finding"
                      >
                        <div className="pdf-finding-heading">
                          <span className="pdf-finding-number">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <div>
                            <p className="pdf-finding-meta">
                              <span className={`pdf-severity pdf-severity-${finding.severity}`}>
                                {SEVERITY_LABELS[finding.severity]}
                              </span>
                              {finding.confidence ? (
                                <span>{CONFIDENCE_LABELS[finding.confidence]}</span>
                              ) : null}
                              {finding.effort ? <span>{EFFORT_LABELS[finding.effort]}</span> : null}
                            </p>
                            <h4>{finding.title}</h4>
                            {finding.location ? (
                              <p className="pdf-location">{finding.location}</p>
                            ) : null}
                          </div>
                        </div>
                        <div className="pdf-finding-content">
                          <div className="pdf-finding-analysis">
                            {finding.problem ? (
                              <p>
                                <strong>Problème</strong>
                                {finding.problem}
                              </p>
                            ) : null}
                            {finding.observation ? (
                              <p>
                                <strong>Observation</strong>
                                {finding.observation}
                              </p>
                            ) : null}
                            {finding.why ? (
                              <p>
                                <strong>Pourquoi c’est important</strong>
                                {finding.why}
                              </p>
                            ) : null}
                            {finding.impact ? (
                              <p>
                                <strong>Impact utilisateur</strong>
                                {finding.impact}
                              </p>
                            ) : null}
                            {(finding.evidence ?? []).map((evidence, evidenceIndex) => (
                              <p key={`${evidence.reference}-${evidenceIndex}`}>
                                <strong>
                                  Preuve · {EVIDENCE_SOURCE_LABELS[evidence.source]} ·{" "}
                                  {evidence.reference}
                                </strong>
                                {evidence.excerpt}
                              </p>
                            ))}
                          </div>
                          <div className="pdf-recommendation">
                            {finding.recommendation ? (
                              <p>
                                <strong>Recommandation</strong>
                                {finding.recommendation}
                              </p>
                            ) : null}
                            {distinctImprovement(finding) ? (
                              <p>
                                <strong>Amélioration proposée</strong>
                                {distinctImprovement(finding)}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          ) : (
            <p>Aucun constat UX/UI fiable n’a été généré pour cette analyse.</p>
          )}
        </section>

        {(report.nonVerified ?? []).length > 0 ? (
          <section className="pdf-strengths">
            <div className="pdf-section-heading">
              <p className="pdf-eyebrow">Limites de l’analyse</p>
              <h2>Non vérifié</h2>
            </div>
            <ul>
              {report.nonVerified.map((item, index) => (
                <li key={`${item}-${index}`}>{item}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {report.quickWins.length > 0 ? (
          <section className="pdf-actions">
            <div className="pdf-section-heading">
              <p className="pdf-eyebrow">Priorités</p>
              <h2>Plan d’action priorisé</h2>
              <p>Classées selon l’impact et l’effort estimés.</p>
            </div>
            <ol>
              {report.quickWins.map((item, index) => (
                <li key={`${item}-${index}`}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <p>{item}</p>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {report.strengths.length > 0 ? (
          <section className="pdf-strengths">
            <div className="pdf-section-heading">
              <p className="pdf-eyebrow">À préserver</p>
              <h2>Points forts</h2>
            </div>
            <ul>
              {report.strengths.map((item, index) => (
                <li key={`${item}-${index}`}>{item}</li>
              ))}
            </ul>
          </section>
        ) : null}

        <footer className="pdf-footer">
          <span>Uxilyse · Audit UX/UI</span>
          <span>Rapport généré le {date}</span>
        </footer>
      </article>

      <header className="lumen-enter flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 w-full sm:flex-1">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-subtle">
            Rapport d’audit · {date}
          </p>
          <h1 className="mt-3 break-words text-display font-medium tracking-tight text-ink">
            {report.productName}
          </h1>
          <p className="mt-3 break-all text-sm text-muted">
            {host ?? "Audit sur captures"}
            {hasSite ? ` · ${site.pages.length} pages analysées` : null}
          </p>
        </div>
        <div className="no-print hidden w-full items-center gap-2 sm:flex sm:w-auto">
          {canShare ? (
            <ShareMenu
              copied={copied}
              sharing={sharing}
              onCopyText={copy}
              onShareLink={() => void share()}
            />
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={copy}
              className="flex-1 gap-1.5 sm:flex-none"
            >
              {copied ? <Check className="pop-in size-3.5" /> : <Copy className="size-3.5" />}
              {copied ? "Copié" : "Copier"}
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => void exportPdf()}
            className="flex-1 gap-1.5 sm:flex-none"
          >
            <Download className="size-3.5" />
            Exporter en PDF
          </Button>
        </div>
      </header>

      {!readOnly && accountLoaded && !account && current.serverId ? (
        <p className="no-print lumen-enter-2 mt-6 rounded-xl bg-wash px-4 py-3.5 text-sm leading-relaxed text-muted">
          Retrouvez cet audit et suivez l’évolution du score :{" "}
          <Link to="/compte" className="font-medium text-ink underline underline-offset-4">
            créer un compte gratuit
          </Link>
          .
        </p>
      ) : null}

      <section className="report-score lumen-enter-2 mt-8 grid gap-6 rounded-2xl border border-line/70 bg-surface p-6 shadow-border sm:grid-cols-[160px_minmax(0,1fr)] sm:items-center sm:gap-8 sm:p-7">
        <div className="flex flex-col items-center">
          <ScoreRing score={report.score} size={132} />
          <span className="mt-3 text-xs font-medium uppercase tracking-wide text-subtle">
            Score global / 100
          </span>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-subtle">Verdict</p>
          <h2 className="mt-3 text-[1.375rem] font-medium leading-snug tracking-tight text-ink sm:text-2xl">
            {report.verdict}
          </h2>
          <p className="mt-4 max-w-2xl text-[0.9375rem] leading-relaxed text-muted sm:text-base">
            {report.summary}
          </p>
          {ordered.length > 0 ? (
            <div className="no-print mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
              <Button asChild size="sm">
                <Link
                  to="/designers"
                  search={contactSearch}
                  onClick={() => track("cta_clicked", { where: "rapport-haut" })}
                >
                  Faire corriger ces points
                </Link>
              </Button>
              <span className="text-caption text-muted">
                {criticalCount > 0
                  ? `${criticalCount} ${criticalCount > 1 ? "problèmes critiques" : "problème critique"} à traiter`
                  : `${ordered.length} ${ordered.length > 1 ? "constats" : "constat"} à traiter`}
              </span>
            </div>
          ) : null}
        </div>
      </section>

      {report.quickWins.length > 0 ? (
        <section className="mt-12" aria-labelledby="quick-wins-heading">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.12em] text-subtle">
                Pour passer à l’action
              </p>
              <h2
                id="quick-wins-heading"
                className="mt-1.5 text-[1.375rem] font-medium leading-snug tracking-tight text-ink"
              >
                Plan d’action priorisé
              </h2>
              <p className="mt-2 text-sm text-muted">
                Classées selon l’impact et l’effort estimés.
              </p>
            </div>
            <span className="shrink-0 whitespace-nowrap pb-0.5 text-caption text-subtle">
              {report.quickWins.length} actions
            </span>
          </div>
          <ol className="mt-5 grid gap-4 md:grid-cols-3">
            {report.quickWins.map((item, index) => (
              <li
                key={`${item}-${index}`}
                className="report-quick-win flex gap-3 rounded-xl border border-line/70 bg-surface p-5 shadow-border"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-xs font-medium tabular-nums text-bg">
                  {index + 1}
                </span>
                <span className="pt-0.5 text-[0.9375rem] leading-relaxed text-ink">{item}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {desktopPreview ? (
        <div className="mt-12 overflow-hidden rounded-xl border border-line/70 bg-wash shadow-border">
          <img
            src={desktopPreview}
            alt={`Aperçu de ${report.productName}`}
            loading="lazy"
            decoding="async"
            className="max-h-[480px] w-full object-contain object-top"
          />
        </div>
      ) : null}

      <section className="report-scores mt-10 overflow-hidden rounded-xl border border-line/70 bg-surface">
        <button
          type="button"
          onClick={() => setScoresOpen((open) => !open)}
          aria-expanded={scoresOpen}
          className="flex min-h-14 w-full items-center justify-between gap-4 px-5 text-left hover:bg-wash/50"
        >
          <span>
            <span className="block text-sm font-medium text-ink">Détail des scores</span>
            <span className="mt-0.5 block text-xs text-subtle">
              {hasSite ? "Par critère · synthèse du site" : "Par critère · sur 100"}
            </span>
          </span>
          <ChevronDown
            className={cn("size-4 text-subtle transition-transform", scoresOpen && "rotate-180")}
          />
        </button>
        <ul
          className={cn(
            "grid grid-cols-2 gap-3 border-t border-line/70 p-5 sm:grid-cols-4",
            !scoresOpen && "hidden",
          )}
        >
          {SCORE_KEYS.map((key) => (
            <li key={key} className="rounded-lg bg-wash/55 px-3 py-3 sm:px-4">
              <p className="text-xs leading-snug text-muted">{SCORE_LABELS[key]}</p>
              <p className="mt-2 text-lg font-medium tabular-nums text-ink">
                {report.scores[key]}
                <span className="ml-1 text-xs font-normal text-subtle">/100</span>
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-14" aria-labelledby="findings-heading">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.12em] text-subtle">
              Analyse détaillée
            </p>
            <h2
              id="findings-heading"
              className="mt-1.5 text-[1.375rem] font-medium leading-snug tracking-tight text-ink"
            >
              Constats à traiter
            </h2>
          </div>
          <span className="pb-0.5 text-caption text-subtle">{ordered.length} constats</span>
        </div>
        <div className="mt-6 space-y-9">
          {findingGroups.map((group) => (
            <div key={group.category} className="space-y-3">
              <h3 className="text-base font-medium tracking-tight text-ink">{group.category}</h3>
              <ol className="space-y-4">
                {group.findings.map(({ finding, index }) => (
                  <FindingCard
                    key={`${finding.category}-${finding.title}-${index}`}
                    finding={finding}
                    index={index}
                  />
                ))}
              </ol>
            </div>
          ))}
        </div>
        {ordered.length === 0 ? (
          <p className="mt-4 rounded-lg bg-surface px-5 py-4 text-sm leading-relaxed text-muted shadow-border">
            Aucun constat UX/UI fiable n&apos;a été généré pour cette analyse. Relancez-la avec le
            moteur IA activé pour obtenir une lecture visuelle complète.
          </p>
        ) : null}
      </section>

      {(report.nonVerified ?? []).length > 0 ? (
        <section
          className="mt-12 rounded-xl border border-line/70 bg-surface p-6 shadow-border"
          aria-labelledby="non-verified-heading"
        >
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-subtle">
            Limites de l’analyse
          </p>
          <h2
            id="non-verified-heading"
            className="mt-1.5 text-lg font-medium tracking-tight text-ink"
          >
            Non vérifié
          </h2>
          <ul className="mt-4 space-y-3">
            {report.nonVerified.map((item, index) => (
              <li key={`${item}-${index}`} className="text-sm leading-relaxed text-muted">
                {item}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {report.strengths.length > 0 ? (
        <details className="group mt-10 overflow-hidden rounded-xl border border-line/70 bg-surface">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 text-sm font-medium text-ink marker:hidden hover:bg-wash/50 [&::-webkit-details-marker]:hidden">
            Points forts
            <span className="flex items-center gap-2 text-xs font-normal text-subtle">
              {report.strengths.length} réussites
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
            </span>
          </summary>
          <ul className="border-t border-line/70 px-5">
            {report.strengths.map((item, index) => (
              <li
                key={`${item}-${index}`}
                className="flex gap-3 border-b border-line/60 py-4 text-[0.9375rem] leading-relaxed text-muted last:border-0"
              >
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-praise" />
                {item}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {canShare && current.serverId ? (
        <EmailReportCard auditId={current.serverId} defaultEmail={account?.email ?? ""} />
      ) : null}

      {/* Contact CTA */}
      <section className="no-print mt-14 rounded-lg bg-surface px-6 py-8 text-center shadow-border">
        <h2 className="text-title font-medium tracking-tight text-ink">
          {ordered.length > 0
            ? `Corrigez ${ordered.length > 1 ? `ces ${ordered.length} points` : "ce point"} avec un designer`
            : "Besoin d'aller plus loin ?"}
        </h2>
        <p className="mx-auto mt-3 max-w-md text-[0.9375rem] leading-relaxed text-muted">
          {report.score < 80
            ? `Votre score est de ${report.score}/100 : il y a une vraie marge de progression. Un designer peut transformer ces constats en améliorations concrètes.`
            : "Un accompagnement adapté peut transformer ces constats en améliorations concrètes."}
        </p>
        <Button asChild size="lg" className="mt-6">
          <Link
            to="/designers"
            search={contactSearch}
            onClick={() => track("cta_clicked", { where: "rapport-bas" })}
          >
            Être accompagné
          </Link>
        </Button>
      </section>

      <div id="report-end" aria-hidden="true" className="h-px" />

      <div className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/90 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl sm:hidden">
        <div className="mx-auto flex max-w-md gap-2">
          {canShare ? (
            <ShareMenu
              mobile
              copied={copied}
              sharing={sharing}
              onCopyText={copy}
              onShareLink={() => void share()}
            />
          ) : (
            <Button variant="outline" size="lg" onClick={copy} className="flex-1">
              {copied ? <Check className="pop-in size-4" /> : <Copy className="size-4" />}
              {copied ? "Copié" : "Copier"}
            </Button>
          )}
          <Button size="lg" onClick={() => void exportPdf()} className="flex-[1.4]">
            <Download className="size-4" />
            Exporter en PDF
          </Button>
        </div>
      </div>
    </main>
  );
}

/** Un seul bouton « Partager » : lien de lecture ou texte du rapport, au choix. */
function ShareMenu({
  copied,
  sharing,
  mobile = false,
  onCopyText,
  onShareLink,
}: {
  copied: boolean;
  sharing: boolean;
  mobile?: boolean;
  onCopyText: () => void;
  onShareLink: () => void;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const options = [
    {
      icon: Link2,
      title: "Lien de lecture",
      hint: "Une page en lecture seule, que vous pouvez désactiver.",
      run: onShareLink,
    },
    {
      icon: Copy,
      title: "Texte du rapport",
      hint: "À coller dans un e-mail ou un document.",
      run: onCopyText,
    },
  ];

  return (
    <div className={`relative ${mobile ? "flex-1" : "flex-1 sm:flex-none"}`}>
      <Button
        variant={mobile ? "outline" : "ghost"}
        size={mobile ? "lg" : "sm"}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={sharing}
        onClick={() => setOpen((current) => !current)}
        className={`w-full gap-1.5 ${mobile ? "" : "sm:w-auto"}`}
      >
        {copied ? (
          <Check className={`pop-in ${mobile ? "size-4" : "size-3.5"}`} />
        ) : (
          <Share2 className={mobile ? "size-4" : "size-3.5"} />
        )}
        {copied ? "Copié" : "Partager"}
        <ChevronDown
          className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </Button>
      {open ? (
        <>
          <button
            type="button"
            aria-label="Fermer le menu"
            tabIndex={-1}
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div
            role="menu"
            className={`pop-in absolute z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-surface p-1.5 shadow-[var(--shadow-soft)] ${
              mobile
                ? "bottom-full left-0 mb-2 origin-bottom-left"
                : "right-0 top-full mt-2 origin-top-right"
            }`}
          >
            {options.map(({ icon: Icon, title, hint, run }) => (
              <button
                key={title}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  run();
                }}
                className="flex min-h-14 w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors active:bg-wash [@media(hover:hover)]:hover:bg-wash"
              >
                <Icon className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">{title}</span>
                  <span className="block text-caption leading-snug text-muted">{hint}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
