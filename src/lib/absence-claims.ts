/**
 * Les constats du type « il manque X » sont les plus risqués : le modèle ne voit qu'un extrait du
 * site (haut de la première page et quelques paragraphes). Une absence n'est donc crédible que si
 * un fait calculé l'établit, ou si elle concerne la zone visible sur la capture (haut de page).
 * Sinon, le constat est retiré du rapport et rangé dans « à vérifier ».
 */

const ABSENCE_PATTERNS: RegExp[] = [
  /\baucun(?:e|s|es)?\b/i,
  /\babsen(?:ce|t|te|ts|tes)\b/i,
  /\bpas d(?:e |['’])/i,
  /\bn['’]y a pas\b/i,
  /\bne (?:propose|présente|montre|contient|comporte|met|affiche|fournit|donne)(?:nt)? pas\b/i,
  /\bmanque(?:nt)? (?:un|une|des|le|la|les|d['’]un|d['’]une)\b/i,
  // « manque de preuve sociale » est une absence ; « manque de contraste » est une remarque de qualité.
  /\bmanque(?:nt)? d(?:e |es |['’])(?!contraste|clarté|lisibilité|visibilité|hiérarchie|cohérence|aération|rythme|respiration|précision|fluidité|homogénéité)/i,
  /\b(?:introuvable|inexistant(?:e|s|es)?|dépourvu(?:e|s|es)?)\b/i,
  /\bnon (?:visible|présent|affiché)(?:e|s|es)?\b/i,
  /\bmanquant(?:e|s|es)?\b/i,
];

/** Zones couvertes par la capture automatique (haut de la page, sans défilement). */
const ABOVE_THE_FOLD =
  /\b(?:hero|en-tête|entête|header|navigation|menu|haut de (?:la )?page|bandeau|première vue|premier écran)\b/i;

type FindingLike = {
  title: string;
  problem: string;
  observation: string;
  location: string;
  evidence: { source: "page_text" | "objective_fact" | "screenshot" }[];
};

export function assertsAbsence(finding: Pick<FindingLike, "title" | "problem" | "observation">) {
  const text = `${finding.title}. ${finding.problem}. ${finding.observation}`;
  return ABSENCE_PATTERNS.some((pattern) => pattern.test(text));
}

/** Vrai si le constat affirme une absence que rien de vérifiable n'établit. */
export function isUnverifiableAbsence(finding: FindingLike) {
  if (!assertsAbsence(finding)) return false;
  if (finding.evidence.some((item) => item.source === "objective_fact")) return false;
  const seenOnScreenshot = finding.evidence.some((item) => item.source === "screenshot");
  return !(seenOnScreenshot && ABOVE_THE_FOLD.test(finding.location));
}

/** Retire d'un texte les phrases qui affirment une absence (« il manque… », « aucun… »). */
export function dropAbsenceSentences(text: string) {
  return text
    .trim()
    .split(/(?<=[.!?])\s+/u)
    .filter((sentence) => sentence && !ABSENCE_PATTERNS.some((pattern) => pattern.test(sentence)))
    .join(" ")
    .trim();
}
