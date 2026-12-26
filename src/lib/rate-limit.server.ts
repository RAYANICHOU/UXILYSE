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

export const AUDIT_RULES = [RATE_LIMITS.auditShort, RATE_LIMITS.auditDaily];
export const AUDIT_USER_RULES = [RATE_LIMITS.auditShortUser, RATE_LIMITS.auditDailyUser];

/**
 * Quota d'audits : par compte pour un utilisateur connecté, par connexion sinon.
 * `refund()` rend le quota quand l'audit échoue.
 */
export async function takeAuditQuota(query: RateLimitQuery, userId: string | null) {
  const rules = userId ? AUDIT_USER_RULES : AUDIT_RULES;
  const client = userId
    ? `user:${userId}`
    : clientFingerprint(getRequest()?.headers, process.env.ADMIN_SESSION_SECRET ?? "");
  let limited = false;
  for (const rule of rules) {
    if ((await hitRateLimit(query, rule, client)).limited) limited = true;
  }
  return {
    limited,
    refund: async () => {
      for (const rule of rules) await refundRateLimit(query, rule, client);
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
