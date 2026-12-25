import type { AuditReport } from "./audit-types.ts";

/** Texte brut de l'e-mail : lisible partout, sans mise en forme à maintenir. */
export function buildReportEmail(report: AuditReport, link: string) {
  const findings = report.findings
    .filter((finding) => finding.severity !== "praise")
    .slice(0, 5)
    .map((finding, index) =>
      `${index + 1}. ${finding.title}\n   ${finding.recommendation ?? ""}`.trimEnd(),
    )
    .join("\n\n");
  return [
    `Bonjour,`,
    ``,
    `Voici votre audit UX/UI de ${report.productName} : score ${report.score}/100.`,
    ``,
    report.verdict,
    ``,
    report.summary,
    ``,
    findings ? `À traiter en priorité :\n\n${findings}` : "",
    ``,
    `Rapport complet : ${link}`,
    ``,
    `Uxilyse`,
  ]
    .filter((line, index, all) => !(line === "" && all[index - 1] === ""))
    .join("\n");
}
