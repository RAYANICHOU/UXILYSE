import { getRequest } from "@tanstack/react-start/server";
import {
  RATE_LIMITS,
  clientFingerprint,
  hitRateLimit,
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
export const LOGIN_RULES = [RATE_LIMITS.adminLogin];
export const CONTACT_RULES = [RATE_LIMITS.contact];
export const ACCOUNT_RULES = [RATE_LIMITS.accountAuth];
export const TRACK_RULES = [RATE_LIMITS.track];
export const EMAIL_REPORT_RULES = [RATE_LIMITS.emailReport];
export const ACCOUNT_CHECK_RULES = [RATE_LIMITS.accountCheck];
export const EMAIL_CODE_RULES = [RATE_LIMITS.emailCode];
export const SHARE_RULES = [RATE_LIMITS.share];
