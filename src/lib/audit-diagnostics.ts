/**
 * Causes techniques des audits échoués, pour l'administration.
 * Le visiteur ne voit toujours qu'un message sobre ; ici on garde la vraie cause, l'endroit où
 * regarder et ce qu'il faut vérifier. Module sans dépendance serveur : il sert aussi à l'affichage.
 */

export type AuditCause =
  | "config_missing_key"
  | "openrouter_key"
  | "openrouter_access"
  | "openrouter_credits"
  | "openrouter_rate_limit"
  | "openrouter_model_missing"
  | "openrouter_overloaded"
  | "openrouter_bad_request"
  | "openrouter_error"
  | "openrouter_timeout"
  | "openrouter_network"
  | "model_truncated"
  | "model_invalid_json"
  | "model_empty"
  | "report_incomplete"
  | "function_timeout"
  | "server_error"
  | "unknown";

export type CauseInfo = {
  label: string;
  /** Service ou partie du code concernée. */
  where: string;
  /** Ce qu'il faut regarder, dans l'ordre. */
  checks: string[];
};

const VERCEL_LOGS =
  "Vercel › ton projet › Logs : filtrer sur « [lumen] » à l'heure de l'audit pour voir l'erreur complète.";

export const CAUSES: Record<AuditCause, CauseInfo> = {
  config_missing_key: {
    label: "Clé OpenRouter absente",
    where: "Configuration Vercel (variable OPENROUTER_API_KEY)",
    checks: [
      "Vercel › Settings › Environment Variables : la variable OPENROUTER_API_KEY existe-t-elle pour l'environnement Production ?",
      "Redéployer après tout changement de variable : elle n'est lue qu'au démarrage.",
    ],
  },
  openrouter_key: {
    label: "Clé OpenRouter refusée (401)",
    where: "OpenRouter · authentification",
    checks: [
      "openrouter.ai/settings/keys : la clé est-elle active (non supprimée, non désactivée) ?",
      "Vercel › Environment Variables : valeur collée sans guillemets ni espace, pour l'environnement Production.",
      "Redéployer après avoir remplacé la clé.",
    ],
  },
  openrouter_access: {
    label: "Accès refusé par OpenRouter (403)",
    where: "OpenRouter · droits de la clé ou du modèle",
    checks: [
      "openrouter.ai/settings/keys : limite ou restriction posée sur la clé ?",
      "Paramètres de confidentialité du compte : les modèles gratuits peuvent exiger une autorisation sur l'usage des données.",
      "Le modèle est-il disponible dans ta région ou pour ton compte ?",
    ],
  },
  openrouter_credits: {
    label: "Crédits OpenRouter insuffisants (402)",
    where: "OpenRouter · solde du compte",
    checks: [
      "openrouter.ai/settings/credits : solde positif ? Le modèle de secours est payant et a besoin de crédits.",
      "Statistiques de l'admin : la clé a-t-elle atteint son plafond ?",
    ],
  },
  openrouter_rate_limit: {
    label: "Quota OpenRouter atteint (429)",
    where: "OpenRouter · limite de requêtes",
    checks: [
      "Les modèles gratuits ont un quota par minute et par jour : attendre, ou activer un modèle payant.",
      "Vérifier que le modèle de secours payant a bien pris le relais (crédits disponibles).",
    ],
  },
  openrouter_model_missing: {
    label: "Modèle introuvable (404)",
    where: "Code · nom du modèle dans src/lib/run-audit.ts (askOpenRouter)",
    checks: [
      "Le modèle a peut-être été retiré ou renommé sur OpenRouter : vérifier son nom sur openrouter.ai/models.",
      "Variable OPENROUTER_FALLBACK_MODEL du modèle de secours, si elle est définie.",
    ],
  },
  openrouter_overloaded: {
    label: "Modèle indisponible côté fournisseur (503)",
    where: "OpenRouter · fournisseur du modèle",
    checks: [
      "Panne ou surcharge temporaire : consulter openrouter.ai/status.",
      "Si cela se répète, changer de modèle principal.",
    ],
  },
  openrouter_bad_request: {
    label: "Requête refusée par le modèle (400)",
    where: "Code · requête envoyée dans askOpenRouter (src/lib/run-audit.ts)",
    checks: [
      "Le modèle accepte-t-il les images et la réponse structurée (json_schema) ?",
      "Captures trop lourdes ou trop grandes ? Voir le détail de la réponse ci-dessous.",
    ],
  },
  openrouter_error: {
    label: "Erreur renvoyée par OpenRouter",
    where: "OpenRouter",
    checks: ["Lire le détail ci-dessous et consulter openrouter.ai/status.", VERCEL_LOGS],
  },
  openrouter_timeout: {
    label: "OpenRouter trop lent (plus de 95 s)",
    where: "OpenRouter · temps de réponse du modèle",
    checks: [
      "Site volumineux ou modèle surchargé : réessayer, ou choisir un modèle plus rapide.",
      "Réduire le texte ou le nombre de captures envoyés au modèle (run-audit.ts).",
    ],
  },
  openrouter_network: {
    label: "OpenRouter injoignable depuis le serveur",
    where: "Réseau · connexion Vercel vers OpenRouter",
    checks: ["Consulter openrouter.ai/status et vercel-status.com.", VERCEL_LOGS],
  },
  model_truncated: {
    label: "Rapport tronqué par le modèle",
    where: "Code · max_tokens dans askOpenRouter (src/lib/run-audit.ts)",
    checks: [
      "La réponse a atteint la limite de longueur : augmenter max_tokens ou réduire le contenu envoyé.",
    ],
  },
  model_invalid_json: {
    label: "Réponse du modèle illisible (JSON invalide)",
    where: "Modèle · respect du schéma de réponse",
    checks: [
      "Le modèle ne suit pas bien la réponse structurée : essayer un autre modèle.",
      VERCEL_LOGS,
    ],
  },
  model_empty: {
    label: "Réponse vide du modèle",
    where: "Modèle · refus ou filtre",
    checks: [
      "Le modèle a peut-être refusé la demande ou été filtré : voir finish_reason dans les journaux.",
      VERCEL_LOGS,
    ],
  },
  report_incomplete: {
    label: "Rapport incomplet après contrôle",
    where: "Code · validation du rapport (sanitizeReport, audit-evidence)",
    checks: [
      "Il manquait le nom, le verdict ou le résumé : le modèle a mal rempli le schéma.",
      "Réessayer ; si c'est fréquent, changer de modèle ou assouplir la validation.",
    ],
  },
  function_timeout: {
    label: "Analyse interrompue (durée maximale dépassée)",
    where: "Vercel · durée maximale de la fonction",
    checks: [
      "L'audit a dépassé la durée autorisée par le forfait : Vercel › Settings › Functions (durée maximale, Fluid compute).",
      "Site très volumineux ou modèle lent : réduire le contenu envoyé.",
    ],
  },
  server_error: {
    label: "Erreur interne du serveur",
    where: "Code · exception inattendue",
    checks: ["Lire le détail ci-dessous.", VERCEL_LOGS, "Base de données (Neon) joignable ?"],
  },
  unknown: {
    label: "Cause non enregistrée",
    where: "Inconnue (audit antérieur au suivi des causes)",
    checks: [VERCEL_LOGS],
  },
};

/** Erreur du moteur d'audit, avec sa cause et le détail technique à conserver. */
export class AuditEngineError extends Error {
  readonly code: AuditCause;
  readonly status?: number;
  readonly detail?: string;
  constructor(code: AuditCause, message: string, options?: { status?: number; detail?: string }) {
    super(message);
    this.name = "AuditEngineError";
    this.code = code;
    this.status = options?.status;
    this.detail = options?.detail;
  }
}

export type AuditDiagnosis = { cause: AuditCause; detail: string };

/** Associe un code HTTP d'OpenRouter à sa cause. */
export function causeForOpenRouterStatus(status: number): AuditCause {
  if (status === 400) return "openrouter_bad_request";
  if (status === 401) return "openrouter_key";
  if (status === 402) return "openrouter_credits";
  if (status === 403) return "openrouter_access";
  if (status === 404) return "openrouter_model_missing";
  if (status === 429) return "openrouter_rate_limit";
  if (status === 502 || status === 503 || status === 504) return "openrouter_overloaded";
  return "openrouter_error";
}

/** Déduit la cause et le détail technique (court, sans secret) d'une erreur attrapée. */
export function diagnoseAuditError(error: unknown): AuditDiagnosis {
  if (error instanceof AuditEngineError) {
    const parts = [error.status ? `HTTP ${error.status}` : null, error.detail || error.message];
    return { cause: error.code, detail: parts.filter(Boolean).join(" · ").slice(0, 600) };
  }
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : String(error);
  if (name === "TimeoutError" || name === "AbortError") {
    return { cause: "openrouter_timeout", detail: `${name}: ${message}`.slice(0, 600) };
  }
  if (/fetch failed|ENOTFOUND|ECONNRESET|ECONNREFUSED|ETIMEDOUT/i.test(message)) {
    return { cause: "openrouter_network", detail: message.slice(0, 600) };
  }
  return { cause: "server_error", detail: message.slice(0, 600) };
}

/** Cause à afficher pour une ligne d'audit, y compris les anciennes sans cause enregistrée. */
export function resolveCause(errorCause: string | null, errorKind: string | null): AuditCause {
  if (errorCause && errorCause in CAUSES) return errorCause as AuditCause;
  if (errorKind === "timeout") return "function_timeout";
  if (errorKind === "server") return "server_error";
  return "unknown";
}
