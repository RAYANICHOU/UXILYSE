/**
 * Limitation de débit par client (fenêtre fixe, stockée en base).
 * Sert à protéger les audits (coût OpenRouter), la connexion admin et les formulaires.
 * En cas de panne de la base, la limite est ignorée (fail-open) pour ne pas bloquer le site.
 * Si les limites semblent trop strictes ou trop larges, ajuster RATE_LIMITS ci-dessous.
 */
import { createHash } from "node:crypto";

export const RATE_LIMITS = {
  auditShort: { scope: "audit-10m", limit: 6, windowSeconds: 10 * 60 },
  auditDaily: { scope: "audit-1d", limit: 30, windowSeconds: 24 * 60 * 60 },
  // Comptes connectés : plafond propre à chaque compte (et non à la connexion partagée).
  auditShortUser: { scope: "audit-10m-user", limit: 30, windowSeconds: 10 * 60 },
  auditDailyUser: { scope: "audit-1d-user", limit: 200, windowSeconds: 24 * 60 * 60 },
  adminLogin: { scope: "admin-login", limit: 8, windowSeconds: 15 * 60 },
  contact: { scope: "contact", limit: 5, windowSeconds: 60 * 60 },
  accountAuth: { scope: "account-auth", limit: 10, windowSeconds: 15 * 60 },
  track: { scope: "track", limit: 150, windowSeconds: 10 * 60 },
  emailReport: { scope: "email-report", limit: 5, windowSeconds: 60 * 60 },
  accountCheck: { scope: "account-check", limit: 20, windowSeconds: 15 * 60 },
  passwordReset: { scope: "password-reset", limit: 5, windowSeconds: 60 * 60 },
  share: { scope: "share", limit: 30, windowSeconds: 60 * 60 },
  feedback: { scope: "feedback", limit: 20, windowSeconds: 60 * 60 },
} as const;

export type RateLimitRule = {
  readonly scope: string;
  readonly limit: number;
  readonly windowSeconds: number;
};

export type RateLimitQuery = <T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
) => Promise<T[]>;

/** Identifiant anonymisé du client : l'adresse IP n'est jamais stockée en clair. */
export function clientFingerprint(headers: Headers | undefined, salt = ""): string {
  const forwarded = headers?.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = headers?.get("x-real-ip")?.trim() || forwarded || "unknown";
  return createHash("sha256").update(`${salt}|${ip}`).digest("hex").slice(0, 32);
}

const HIT_QUERY = `
  insert into rate_limits (scope, client, window_start, hits)
  values (
    $1,
    $2,
    to_timestamp(floor(extract(epoch from now()) / $3::int) * $3::int),
    1
  )
  on conflict (scope, client, window_start)
  do update set hits = rate_limits.hits + 1
  returning hits
`;

/** Enregistre un appel et indique si le client dépasse la limite de la règle. */
export async function hitRateLimit(
  query: RateLimitQuery,
  rule: RateLimitRule,
  client: string,
): Promise<{ limited: boolean; hits: number }> {
  try {
    const [row] = await query<{ hits: number }>(HIT_QUERY, [
      rule.scope,
      client,
      rule.windowSeconds,
    ]);
    const hits = Number(row?.hits ?? 0);
    return { limited: hits > rule.limit, hits };
  } catch (error) {
    console.error("[rate-limit] check failed, allowing request", error);
    return { limited: false, hits: 0 };
  }
}

/** Rend un appel au compteur de la fenêtre courante (audit échoué : il ne doit pas consommer le quota). */
export async function refundRateLimit(query: RateLimitQuery, rule: RateLimitRule, client: string) {
  try {
    await query(
      `update rate_limits set hits = greatest(hits - 1, 0)
       where scope = $1 and client = $2
         and window_start = to_timestamp(floor(extract(epoch from now()) / $3::int) * $3::int)`,
      [rule.scope, client, rule.windowSeconds],
    );
  } catch (error) {
    console.error("[rate-limit] refund failed", error);
  }
}

/** Supprime les compteurs expirés (appelé par la tâche de nettoyage). */
export async function pruneRateLimits(query: RateLimitQuery) {
  await query("delete from rate_limits where window_start < now() - interval '2 days'");
}
