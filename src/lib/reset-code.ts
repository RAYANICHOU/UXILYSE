/**
 * Codes à usage unique pour réinitialiser un mot de passe (table login_codes).
 * Une seule ligne par adresse : un nouveau code remplace l'ancien. Seul un hachage est conservé.
 * Le code expire vite et se bloque après quelques essais ratés.
 */
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const RESET_CODE_MINUTES = 15;
export const RESET_MAX_ATTEMPTS = 5;
/** Délai minimal entre deux envois pour une même adresse. */
export const RESET_RESEND_SECONDS = 60;

export type CodeQuery = <T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
) => Promise<T[]>;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function generateCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

function hashCode(email: string, code: string, secret: string) {
  return createHmac("sha256", secret).update(`${email}|${code}`).digest("hex");
}

/** Vrai si un code vient d'être envoyé à cette adresse (évite les envois en rafale). */
export async function resetRecentlySent(query: CodeQuery, email: string) {
  const rows = await query(
    `select 1 from login_codes
     where email = $1 and created_at > now() - ($2::int * interval '1 second')`,
    [normalizeEmail(email), RESET_RESEND_SECONDS],
  );
  return rows.length > 0;
}

/** Crée (ou remplace) le code de l'adresse et le retourne en clair, pour l'e-mail. */
export async function issueResetCode(query: CodeQuery, email: string, secret: string) {
  const normalized = normalizeEmail(email);
  const code = generateCode();
  await query(
    `insert into login_codes (email, code_hash, attempts, expires_at, created_at)
     values ($1, $2, 0, now() + ($3::int * interval '1 minute'), now())
     on conflict (email) do update
       set code_hash = excluded.code_hash, attempts = 0,
           expires_at = excluded.expires_at, created_at = excluded.created_at`,
    [normalized, hashCode(normalized, code, secret), RESET_CODE_MINUTES],
  );
  return code;
}

/**
 * Vérifie le code. Chaque essai est compté avant la comparaison, en une seule requête : des essais
 * simultanés ne peuvent donc pas dépasser la limite. Un code juste est consommé.
 */
export async function consumeResetCode(
  query: CodeQuery,
  email: string,
  code: string,
  secret: string,
) {
  const normalized = normalizeEmail(email);
  const [row] = await query<{ code_hash: string }>(
    `update login_codes set attempts = attempts + 1
     where email = $1 and attempts < $2 and expires_at > now()
     returning code_hash`,
    [normalized, RESET_MAX_ATTEMPTS],
  );
  if (!row) {
    // Expiré ou trop d'essais : on retire le code pour qu'il ne serve plus.
    await query("delete from login_codes where email = $1 and expires_at <= now()", [normalized]);
    return false;
  }
  const expected = Buffer.from(row.code_hash, "hex");
  const actual = Buffer.from(hashCode(normalized, code.trim(), secret), "hex");
  const ok = expected.length === actual.length && timingSafeEqual(expected, actual);
  if (ok) await query("delete from login_codes where email = $1", [normalized]);
  return ok;
}
