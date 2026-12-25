/**
 * Liste des événements de l'entonnoir (partagée client / serveur).
 * Ajouter un événement ici, puis l'appeler avec track() ; le panneau « Statistiques » de l'admin
 * n'affiche que les étapes de FUNNEL_STEPS.
 */
export const EVENT_NAMES = [
  "visit",
  "audit_started",
  "audit_succeeded",
  "audit_failed",
  "audit_cancelled",
  "audit_retried",
  "auth_gate_shown",
  "report_viewed",
  "shared_report_viewed",
  "report_read_end",
  "cta_clicked",
  "contact_sent",
  "report_emailed",
  "share_created",
  "report_exported",
  "account_created",
] as const;

export type EventName = (typeof EVENT_NAMES)[number];

/** Étapes affichées dans l'entonnoir, dans l'ordre. */
export const FUNNEL_STEPS: { name: EventName; label: string }[] = [
  { name: "visit", label: "Visites de l'accueil" },
  { name: "audit_started", label: "Audits lancés" },
  { name: "audit_succeeded", label: "Audits réussis" },
  { name: "report_viewed", label: "Rapports consultés" },
  { name: "report_read_end", label: "Rapports lus jusqu'en bas" },
  { name: "cta_clicked", label: "Clics « Faire corriger »" },
  { name: "contact_sent", label: "Messages envoyés" },
];

export type EventProps = Record<string, string | number | boolean>;
