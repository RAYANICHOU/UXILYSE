import type {
  AuditFinding,
  FindingConfidence,
  FindingEffort,
  FindingSeverity,
} from "@/lib/audit-types";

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

const SEVERITY_IMPACT: Record<Exclude<FindingSeverity, "praise">, number> = {
  critical: 3,
  major: 2,
  minor: 1,
};

const EFFORT_COST: Record<FindingEffort, number> = {
  low: 1,
  medium: 2,
  high: 3,
};

const CONFIDENCE_RANK: Record<FindingConfidence, number> = {
  low: 0,
  medium: 1,
  high: 2,
};

export type FindingThemeGroup = {
  category: string;
  findings: { finding: AuditFinding; index: number }[];
};

function findingPriority(finding: AuditFinding) {
  const impact = SEVERITY_IMPACT[finding.severity as Exclude<FindingSeverity, "praise">] ?? 1;
  const effort = EFFORT_COST[finding.effort] ?? EFFORT_COST.medium;
  return impact / effort;
}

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

export function prioritizeFindings(findings: AuditFinding[]): AuditFinding[] {
  return findings
    .map((finding, index) => ({ finding, index }))
    .sort(
      (left, right) =>
        findingPriority(right.finding) - findingPriority(left.finding) ||
        SEVERITY_RANK[left.finding.severity] - SEVERITY_RANK[right.finding.severity] ||
        left.index - right.index,
    )
    .map(({ finding }) => finding);
}

function normalizeFindingText(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("fr")
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim();
}

function tokenSimilarity(left: string, right: string) {
  const leftTokens = new Set(
    normalizeFindingText(left)
      .split(/\s+/)
      .filter((token) => token.length > 2),
  );
  const rightTokens = new Set(
    normalizeFindingText(right)
      .split(/\s+/)
      .filter((token) => token.length > 2),
  );
  if (!leftTokens.size || !rightTokens.size) return 0;
  const intersection = [...leftTokens].filter((token) => rightTokens.has(token)).length;
  return intersection / new Set([...leftTokens, ...rightTokens]).size;
}

function areDuplicateFindings(left: AuditFinding, right: AuditFinding) {
  if (normalizeFindingText(left.category) !== normalizeFindingText(right.category)) return false;
  if (
    normalizeFindingText(left.title) === normalizeFindingText(right.title) ||
    normalizeFindingText(left.problem) === normalizeFindingText(right.problem)
  ) {
    return true;
  }
  return (
    tokenSimilarity(left.title, right.title) >= 0.65 &&
    tokenSimilarity(left.problem, right.problem) >= 0.65
  );
}

function mergeDuplicatePair(left: AuditFinding, right: AuditFinding): AuditFinding {
  const [primary, secondary] =
    SEVERITY_RANK[left.severity] <= SEVERITY_RANK[right.severity] ? [left, right] : [right, left];
  const evidence = [...primary.evidence];
  for (const item of secondary.evidence) {
    if (evidence.length >= 3) break;
    if (
      !evidence.some(
        (existing) =>
          existing.source === item.source &&
          existing.reference === item.reference &&
          existing.excerpt === item.excerpt,
      )
    ) {
      evidence.push(item);
    }
  }
  const locations = [...new Set([primary.location, secondary.location].filter(Boolean))];
  const confidence =
    CONFIDENCE_RANK[primary.confidence] >= CONFIDENCE_RANK[secondary.confidence]
      ? primary.confidence
      : secondary.confidence;

  return {
    ...primary,
    confidence,
    evidence,
    location: locations.join(" · ").slice(0, 200),
  };
}

export function mergeDuplicateFindings(findings: AuditFinding[]): AuditFinding[] {
  const merged: AuditFinding[] = [];
  for (const finding of findings) {
    const duplicateIndex = merged.findIndex((existing) => areDuplicateFindings(existing, finding));
    if (duplicateIndex === -1) {
      merged.push(finding);
    } else {
      merged[duplicateIndex] = mergeDuplicatePair(merged[duplicateIndex]!, finding);
    }
  }
  return merged;
}

export function groupFindingsByTheme(findings: AuditFinding[]): FindingThemeGroup[] {
  const groups = new Map<string, FindingThemeGroup>();
  findings.forEach((finding, index) => {
    let group = groups.get(finding.category);
    if (!group) {
      group = { category: finding.category, findings: [] };
      groups.set(finding.category, group);
    }
    group.findings.push({ finding, index });
  });
  return [...groups.values()];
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
