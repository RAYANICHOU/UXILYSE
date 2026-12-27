import { getRequest } from "@tanstack/react-start/server";
import {
  RATE_LIMITS,
  clientFingerprint,
  hitRateLimit,
  refundRateLimit,
  type RateLimitQuery,
  type RateLimitRule,
} from "@/lib/rate-limit";

/** Vrai si le client courant dépasse l'une des règles données. */
export async function isRateLimited(query: RateLimitQuery, rules: RateLimitRule[]) {
  const client = clientFingerprint(getRequest()?.headers, process.env.ADMIN_SESSION_SECRET ?? "");
  let limited = false;
  for (const rule of rules) {
    const result = await hitRateLimit(query, rule, client);
    if (result.limited) limited = true;
  }
  return limited;
}

export const FEEDBACK_RULES = [RATE_LIMITS.feedback];
export const AUDIT_RULES = [RATE_LIMITS.auditShort, RATE_LIMITS.auditDaily];
export const AUDIT_USER_RULES = [RATE_LIMITS.auditShortUser, RATE_LIMITS.auditDailyUser];

/**
 * Quota d'audits : par compte pour un utilisateur connecté, par connexion sinon.
 * `refund()` rend le quota quand l'audit échoue.
 */
/**
 * Plafond global d'audits par jour, tous visiteurs confondus : dernier garde-fou contre une
 * dépense imprévue (abus, boucle, pic de trafic). Réglable par AUDIT_GLOBAL_DAILY_LIMIT.
 */
export function globalAuditRule(): RateLimitRule {
  const configured = Number(process.env.AUDIT_GLOBAL_DAILY_LIMIT);
  return {
    scope: "audit-global-1d",
    limit: Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : 400,
    windowSeconds: 24 * 60 * 60,
  };
}

export async function takeAuditQuota(query: RateLimitQuery, userId: string | null) {
  const globalRule = globalAuditRule();
  const globalClient = "global";
  if ((await hitRateLimit(query, globalRule, globalClient)).limited) {
    await refundRateLimit(query, globalRule, globalClient);
    return { limited: true, globalLimited: true, refund: async () => {} };
  }
  const rules = userId ? AUDIT_USER_RULES : AUDIT_RULES;
  const client = userId
    ? `user:${userId}`
    : clientFingerprint(getRequest()?.headers, process.env.ADMIN_SESSION_SECRET ?? "");
  let limited = false;
  for (const rule of rules) {
    if ((await hitRateLimit(query, rule, client)).limited) limited = true;
  }
  if (limited) await refundRateLimit(query, globalRule, globalClient);
  return {
    limited,
    globalLimited: false,
    refund: async () => {
      for (const rule of rules) await refundRateLimit(query, rule, client);
      await refundRateLimit(query, globalRule, globalClient);
    },
  };
}
export const LOGIN_RULES = [RATE_LIMITS.adminLogin];
export const CONTACT_RULES = [RATE_LIMITS.contact];
export const ACCOUNT_RULES = [RATE_LIMITS.accountAuth];
export const TRACK_RULES = [RATE_LIMITS.track];
export const EMAIL_REPORT_RULES = [RATE_LIMITS.emailReport];
export const ACCOUNT_CHECK_RULES = [RATE_LIMITS.accountCheck];
export const PASSWORD_RESET_RULES = [RATE_LIMITS.passwordReset];
export const SHARE_RULES = [RATE_LIMITS.share];
