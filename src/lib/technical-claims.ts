/**
 * Un constat d'audit doit décrire ce que voit un visiteur. Quand le modèle ne lit que le texte d'une
 * page, il lui arrive d'inventer des « problèmes de code » (code exposé, balises, scripts…) que
 * personne ne perçoit à l'écran. Un tel constat n'est gardé que si une capture le montre.
 */

/** Notions qui n'existent que dans la structure de la page : jamais perceptibles par un visiteur. */
const MARKUP_ONLY_PATTERNS: RegExp[] = [
  /\b(?:texte|description|attribut|balise) alt(?:ernatif|ernative)?s?\b/i,
  /\balt\b/i,
  /\btextes? alternatifs?\b/i,
  /\bdescriptions? textuelles?\b/i,
  /\baria(?:-[a-z]+)?\b/i,
  /\b(?:lecteurs? d['’]écran|technologies? d['’]assistance)\b/i,
  /\b(?:seo|référencement|méta(?:données)?|meta ?(?:tag|description|title)?|balise title|titre de l['’]onglet|favicon|sitemap|canonical|robots?\.txt|open graph|schema\.org|données structurées)\b/i,
  /\b(?:viewport|attribut lang|langue de la page|indication d['’]affichage)\b/i,
  /\b(?:h[1-6]|hiérarchie des (?:titres|balises)|balises? de titre)\b/i,
  /\b(?:html|css|javascript|json|xml|dom|api|iframe|balises?|scripts?|source de la page|stack ?trace)\b/i,
];

/** Fuites de code ou de gabarit : un constat n'est gardé que si une capture les montre à l'écran. */
const LEAK_PATTERNS: RegExp[] = [
  // « code » seul, sans les usages courants (code promo, code postal, code de réduction…).
  /\bcode(?!s? (?:promo|postal|postaux|de réduction|de reduction|couleur|pays|client|de confirmation|de vérification|pin|secret|barre|qr|d['’]accès|d['’]invitation|cadeau|de parrainage))/i,
  /\b(?:console|variable|template|placeholder|syntaxe|encodage|undefined|null)\b/i,
  /\{\{|\}\}|&(?:amp|nbsp|quot|lt|gt);|<\/?[a-z][^>]*>/i,
];

type FindingLike = {
  title: string;
  problem: string;
  observation: string;
  location: string;
  evidence: { source: "page_text" | "objective_fact" | "screenshot" }[];
};

function textOf(finding: Pick<FindingLike, "title" | "problem" | "observation" | "location">) {
  return `${finding.title}. ${finding.problem}. ${finding.observation}. ${finding.location}`;
}

export function mentionsTechnicalIssue(
  finding: Pick<FindingLike, "title" | "problem" | "observation" | "location">,
) {
  const text = textOf(finding);
  return [...MARKUP_ONLY_PATTERNS, ...LEAK_PATTERNS].some((pattern) => pattern.test(text));
}

/** Vrai si le constat porte sur la technique plutôt que sur ce que voit le visiteur. */
export function isInvisibleTechnicalFinding(finding: FindingLike) {
  const text = textOf(finding);
  // Structure de la page (texte alternatif, balises, référencement…) : toujours écarté.
  if (MARKUP_ONLY_PATTERNS.some((pattern) => pattern.test(text))) return true;
  // Fuite de code ou de gabarit : gardée seulement si une capture la montre.
  if (!LEAK_PATTERNS.some((pattern) => pattern.test(text))) return false;
  return !finding.evidence.some((item) => item.source === "screenshot");
}
