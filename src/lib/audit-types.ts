/**
 * Contrats partagés des audits : scores, catégories, findings et rapports.
 * Si TypeScript signale une incompatibilité entre le moteur et l'UI du rapport,
 * vérifier ce fichier avant de forcer un cast.
 */
export const SCORE_KEYS = [
  "valueProposition",
  "visualHierarchy",
  "cognitiveLoad",
  "guidance",
  "socialProof",
  "visualAccessibility",
  "emotionalEngagement",
  "contentRichness",
  "visualDesign",
  "consistency",
] as const;

type ScoreKey = (typeof SCORE_KEYS)[number];

export type FindingSeverity = "critical" | "major" | "minor" | "praise";
export type FindingConfidence = "high" | "medium" | "low";
export type FindingEffort = "low" | "medium" | "high";

export type FindingEvidence = {
  source: "page_text" | "objective_fact" | "screenshot";
  reference: string;
  excerpt: string;
};

export const FINDING_CATEGORIES = [
  "Proposition de valeur",
  "Hiérarchie visuelle",
  "Charge cognitive",
  "Guidage utilisateur",
  "Preuve sociale",
  "Accessibilité visuelle",
  "Engagement émotionnel",
  "Densité et richesse du contenu",
  "Design visuel",
  "Cohérence des composants",
] as const;

type FindingCategory = (typeof FINDING_CATEGORIES)[number];

export type AuditScores = Record<ScoreKey, number>;

/** Critères réellement présents dans un rapport (les anciens rapports n'ont que les huit premiers). */
export function scoreKeysOf(scores: Partial<Record<ScoreKey, number>>): ScoreKey[] {
  return SCORE_KEYS.filter((key) => typeof scores[key] === "number");
}

/** Score global : moyenne arrondie des notes présentes ; null s'il n'y en a aucune. */
export function averageScore(scores: Partial<Record<ScoreKey, number>>): number | null {
  const keys = scoreKeysOf(scores);
  if (keys.length === 0) return null;
  const total = keys.reduce((sum, key) => sum + (scores[key] ?? 0), 0);
  return Math.round(total / keys.length);
}

/** Rich finding structure for expert-level feedback */
export type AuditFinding = {
  severity: FindingSeverity;
  confidence: FindingConfidence;
  effort: FindingEffort;
  evidence: FindingEvidence[];
  category: FindingCategory | string;
  title: string;
  /** Zone précise dans l'interface (section + élément exact), surtout pour les retours IA. */
  location?: string;
  /** Short statement of the problem */
  problem: string;
  /** Concrete observation from the page / screenshot */
  observation: string;
  /** Why this matters (principle / heuristic) */
  why: string;
  /** User or business impact */
  impact: string;
  /** Precise, actionable recommendation */
  recommendation: string;
  /** Concrete improvement proposal */
  improvement: string;
};

type AuditSource = "ai";

/** Contexte compris par l'analyse : tout le rapport est jugé par rapport à lui. */
export type AuditContext = {
  siteType: string;
  sector: string;
  audience: string;
  goal: string;
};

export type AuditReport = {
  productName: string;
  /** Absent des rapports créés avant l'ajout du contexte. */
  context?: AuditContext;
  score: number;
  verdict: string;
  summary: string;
  scores: AuditScores;
  strengths: string[];
  findings: AuditFinding[];
  nonVerified: string[];
  quickWins: string[];
  source?: AuditSource;
};

/** Pages covered by the single report stored on AuditRecord. */
export type SiteAudit = {
  pages: { url: string; title: string; path: string }[];
};

export type AuditRecord = {
  id: string;
  /** Identifiant de l'audit côté serveur ; permet le partage et l'enregistrement dans le compte. */
  serverId?: string;
  createdAt: number;
  url?: string;
  imageCount: number;
  /** Canonical report for URL and image audits alike. */
  report: AuditReport;
  /** Multi-page site audit when available */
  site?: SiteAudit;
};

export type AuditImageInput = {
  name: string;
  mime: string;
  dataBase64: string;
  signals?: {
    name: string;
    width: number;
    height: number;
    aspect: "mobile" | "tablet" | "desktop" | "wide";
    brightness: number;
    contrast: number;
    whitespace: number;
    colorCount: number;
    edgeDensity: number;
  };
};

export const SCORE_LABELS: Record<ScoreKey, string> = {
  valueProposition: "Proposition de valeur",
  visualHierarchy: "Hiérarchie visuelle",
  cognitiveLoad: "Charge cognitive",
  guidance: "Guidage utilisateur",
  socialProof: "Preuve sociale",
  visualAccessibility: "Accessibilité visuelle",
  emotionalEngagement: "Engagement émotionnel",
  contentRichness: "Densité et richesse du contenu",
  visualDesign: "Design visuel",
  consistency: "Cohérence des composants",
};

export const SEVERITY_LABELS: Record<FindingSeverity, string> = {
  critical: "Critique",
  major: "Important",
  minor: "Mineur",
  praise: "Réussi",
};
