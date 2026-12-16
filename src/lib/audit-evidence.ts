import type { FindingEvidence } from "@/lib/audit-types";
import type { PageSignals } from "@/lib/site-signals";

export type AuditEvidenceSources = {
  pages: PageSignals[];
  captures: string[];
};

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("fr")
    .replace(/\s+/g, " ")
    .trim();
}

function isSupportedEvidence(evidence: FindingEvidence, sources: AuditEvidenceSources) {
  const excerpt = normalizeText(evidence.excerpt);
  if (excerpt.length < 8) return false;

  if (evidence.source === "screenshot") {
    return sources.captures.includes(evidence.reference);
  }

  const page = sources.pages.find((candidate) => candidate.url === evidence.reference);
  if (!page) return false;

  if (evidence.source === "objective_fact") {
    return page.objectiveFacts.some((fact) => normalizeText(fact).includes(excerpt));
  }

  const pageText = [
    page.title,
    page.documentTitle,
    page.description,
    ...page.headings,
    ...page.actions,
    page.textSample,
  ]
    .map(normalizeText)
    .join("\n");
  return pageText.includes(excerpt);
}

export function validateFindingEvidence(
  value: unknown,
  sources: AuditEvidenceSources,
): FindingEvidence[] {
  if (!Array.isArray(value)) return [];
  const valid: FindingEvidence[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const source = row.source;
    const reference = typeof row.reference === "string" ? row.reference.trim() : "";
    const excerpt = typeof row.excerpt === "string" ? row.excerpt.trim().slice(0, 300) : "";
    if (
      (source !== "page_text" && source !== "objective_fact" && source !== "screenshot") ||
      !reference ||
      !excerpt
    ) {
      continue;
    }

    const evidence: FindingEvidence = { source, reference, excerpt };
    if (!isSupportedEvidence(evidence, sources)) continue;
    if (
      valid.some(
        (existing) =>
          existing.source === evidence.source &&
          existing.reference === evidence.reference &&
          existing.excerpt === evidence.excerpt,
      )
    ) {
      continue;
    }
    valid.push(evidence);
    if (valid.length === 3) break;
  }
  return valid;
}

export function collectNonVerified(generated: unknown, hasPageData: boolean): string[] {
  const items = Array.isArray(generated)
    ? generated
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim().slice(0, 240))
        .filter(Boolean)
    : [];
  const required = [
    hasPageData
      ? "Les interactions réelles, les parcours complets et les états après action n’ont pas été exécutés."
      : "Les titres, métadonnées, descriptions textuelles d’images, liens nommés et libellés de champs ne sont pas vérifiables à partir des captures seules.",
    "La navigation au clavier et avec un lecteur d’écran n’a pas été testée.",
  ];
  return [...new Set([...required, ...items])].slice(0, 12);
}
