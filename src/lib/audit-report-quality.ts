import type { AuditFinding, FindingSeverity } from "@/lib/audit-types";

const SEVERITY_RANK: Record<FindingSeverity, number> = {
  critical: 0,
  major: 1,
  minor: 2,
  praise: 3,
};

const SEVERITY_LABEL: Record<Exclude<FindingSeverity, "praise">, string> = {
  critical: "critique",
  major: "importante",
  minor: "mineure",
};

export function orderFindingsBySeverity(findings: AuditFinding[]): AuditFinding[] {
  return findings
    .map((finding, index) => ({ finding, index }))
    .sort(
      (left, right) =>
        SEVERITY_RANK[left.finding.severity] - SEVERITY_RANK[right.finding.severity] ||
        left.index - right.index,
    )
    .map(({ finding }) => finding);
}

export function reconcileVerdict(generated: string, findings: AuditFinding[]): string {
  const primary = orderFindingsBySeverity(findings)[0];
  if (!primary || primary.severity === "praise") {
    return "Aucun constat étayé n’a été retenu.";
  }

  const prefix = `Priorité ${SEVERITY_LABEL[primary.severity]} : ${primary.title}`;
  const firstSentence = generated.trim().split(/(?<=[.!?])\s+/u, 1)[0] ?? "";
  if (firstSentence.toLocaleLowerCase("fr").startsWith(prefix.toLocaleLowerCase("fr"))) {
    return firstSentence;
  }
  return `${prefix}.`;
}
