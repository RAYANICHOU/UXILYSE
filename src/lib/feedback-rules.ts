/**
 * Règles de la demande d'avis global (modal) : quand la proposer, et quand s'arrêter.
 * Pur et testable : le serveur lui passe l'historique du compte.
 */
export const FIRST_GLOBAL_PROMPT_AT = 3;
const REPEAT_AFTER_ANSWER = 10;
const REPEAT_AFTER_DISMISS = 3;
const MAX_CONSECUTIVE_DISMISSALS = 2;

export type GlobalFeedbackHistory = {
  /** Réponses globales du compte, de la plus récente à la plus ancienne. */
  entries: { dismissed: boolean; auditCount: number }[];
};

export function shouldAskGlobalFeedback(auditCount: number, history: GlobalFeedbackHistory) {
  const [last] = history.entries;
  if (!last) return auditCount >= FIRST_GLOBAL_PROMPT_AT;
  let consecutive = 0;
  for (const entry of history.entries) {
    if (!entry.dismissed) break;
    consecutive += 1;
  }
  if (consecutive >= MAX_CONSECUTIVE_DISMISSALS) return false;
  const wait = last.dismissed ? REPEAT_AFTER_DISMISS : REPEAT_AFTER_ANSWER;
  return auditCount >= last.auditCount + wait;
}
