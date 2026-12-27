/**
 * Sessions des comptes utilisateurs (serveur uniquement).
 * Le jeton aléatoire est envoyé dans un cookie HttpOnly ; seule son empreinte SHA-256 est en base.
 * Si la connexion échoue, vérifier la table app_sessions puis le nom du cookie ci-dessous.
 */
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import { getSql } from "@/lib/db";

const ACCOUNT_COOKIE = "__Host-uxilyse-session";
const SESSION_DAYS = 30;

export type AccountUser = { id: string; email: string; name: string; profession?: string };

function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function hashPassword(password: string, salt: string) {
  return new Promise<string>((resolve, reject) => {
    scrypt(password, salt, 64, (error, key) =>
      error ? reject(error) : resolve(key.toString("hex")),
    );
  });
}

export async function passwordMatches(password: string, salt: string, expectedHash: string) {
  const actual = Buffer.from(await hashPassword(password, salt), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function newSalt() {
  return randomBytes(16).toString("hex");
}

/** Crée la session en base et retourne le jeton à placer dans le cookie. */
export async function createSessionToken(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const sql = await getSql();
  await sql`
    insert into app_sessions (token_hash, user_id, expires_at)
    values (${tokenHash(token)}, ${userId}, now() + ${`${SESSION_DAYS} days`}::interval)
  `;
  return token;
}

/** En-tête Set-Cookie de la session, pour les réponses construites à la main (redirections OAuth). */
export function sessionCookieHeader(token: string) {
  return `${ACCOUNT_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 24 * 60 * 60}`;
}

export async function startAccountSession(userId: string) {
  const token = await createSessionToken(userId);
  setCookie(ACCOUNT_COOKIE, token, {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function endAccountSession() {
  const token = getCookie(ACCOUNT_COOKIE);
  // Le cookie « __Host- » n'est effaçable que si l'en-tête d'expiration porte aussi Secure :
  // on l'efface d'abord, pour qu'une erreur en base ne laisse pas le cookie en place.
  deleteCookie(ACCOUNT_COOKIE, { path: "/", httpOnly: true, secure: true, sameSite: "lax" });
  if (token) {
    try {
      const sql = await getSql();
      await sql`delete from app_sessions where token_hash = ${tokenHash(token)}`;
    } catch (error) {
      console.error("Suppression de la session impossible", error);
    }
  }
}

/** Utilisateur connecté pour la requête courante, ou null. Ne lève jamais d'erreur. */
export async function getSessionUser(): Promise<AccountUser | null> {
  try {
    const token = getCookie(ACCOUNT_COOKIE);
    if (!token) return null;
    const sql = await getSql();
    const [user] = await sql<AccountUser>`
      select u.id, u.email, u.name, u.profession
      from app_sessions s
      join app_users u on u.id = s.user_id
      where s.token_hash = ${tokenHash(token)} and s.expires_at > now()
    `;
    return user ?? null;
  } catch (error) {
    console.error("[account] session lookup failed", error);
    return null;
  }
}

/** Enregistre un audit réussi dans l'historique du compte. Ignore l'absence de table ou de session. */
export async function saveAuditForUser(
  userId: string,
  audit: {
    id: string;
    url: string | null;
    imageCount: number;
    report: { score: number; productName: string };
    site: unknown;
  },
) {
  const sql = await getSql();
  await sql`
    insert into user_audits (id, user_id, url, image_count, product_name, score, report, site)
    values (
      ${audit.id}, ${userId}, ${audit.url}, ${audit.imageCount},
      ${audit.report.productName}, ${audit.report.score},
      ${JSON.stringify(audit.report)}::jsonb,
      ${audit.site ? JSON.stringify(audit.site) : null}::jsonb
    )
    on conflict (id) do nothing
  `;
}

const FREE_COOKIE = "__Host-uxilyse-free";

/** Vrai si ce navigateur a déjà utilisé son audit gratuit sans compte. */
export function hasUsedFreeAudit() {
  return getCookie(FREE_COOKIE) === "1";
}

/** Mémorise (1 an) que l'audit gratuit sans compte a été utilisé. */
export function markFreeAuditUsed() {
  setCookie(FREE_COOKIE, "1", {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 365 * 24 * 60 * 60,
  });
}
