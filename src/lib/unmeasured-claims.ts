/**
 * Le modèle regarde une capture : il ne mesure pas les couleurs. Affirmer un contraste insuffisant
 * ou un manquement aux recommandations d'accessibilité sur un simple coup d'œil n'est pas une
 * preuve. Un tel constat n'est gardé que si un fait calculé l'établit ; sinon il passe dans
 * « à vérifier », avec la mention qu'une mesure est nécessaire.
 */

const CONTRAST_PATTERNS: RegExp[] = [
  /\bcontrast(?:e|es|é|ée|és|ées)?\b/i,
  /\bwcag\b/i,
  /\billisibles?\b/i,
  /\b(?:peu|pas assez|trop) (?:lisibles?|contrasté(?:e|s|es)?)\b/i,
  /\bdifficiles? à lire\b/i,
];

type FindingLike = {
  title: string;
  problem: string;
  observation: string;
  location: string;
  evidence: { source: "page_text" | "objective_fact" | "screenshot" }[];
};

export function assertsContrastProblem(
  finding: Pick<FindingLike, "title" | "problem" | "observation">,
) {
  const text = `${finding.title}. ${finding.problem}. ${finding.observation}`;
  return CONTRAST_PATTERNS.some((pattern) => pattern.test(text));
}

/** Vrai si le constat juge un contraste ou une lisibilité de couleurs sans mesure calculée. */
export function isUnmeasuredContrastClaim(finding: FindingLike) {
  if (!assertsContrastProblem(finding)) return false;
  return !finding.evidence.some((item) => item.source === "objective_fact");
}
