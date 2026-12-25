/**
 * Connexion par Google ou Facebook (flux OAuth 2.0 « code »), serveur uniquement.
 * Variables : GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET et FACEBOOK_APP_ID / FACEBOOK_APP_SECRET.
 * L'URL de retour à déclarer chez le fournisseur est <SITE_URL>/api/oauth/<google|facebook>/callback.
 */
import { createHash, randomBytes } from "node:crypto";
import { getSql } from "@/lib/db";

export type OAuthProvider = "google" | "facebook";
export type OAuthProfile = { id: string; email: string | null; verified: boolean; name: string };

export function isOAuthProvider(value: string): value is OAuthProvider {
  return value === "google" || value === "facebook";
}

function credentials(provider: OAuthProvider) {
  const id = process.env[provider === "google" ? "GOOGLE_CLIENT_ID" : "FACEBOOK_APP_ID"]?.trim();
  const secret =
    process.env[provider === "google" ? "GOOGLE_CLIENT_SECRET" : "FACEBOOK_APP_SECRET"]?.trim();
  return id && secret ? { id, secret } : null;
}

export function configuredProviders() {
  return { google: credentials("google") !== null, facebook: credentials("facebook") !== null };
}

/** Origine publique du site : SITE_URL si défini, sinon celle de la requête. */
export function publicOrigin(request: Request) {
  return process.env.SITE_URL?.trim().replace(/\/+$/, "") || new URL(request.url).origin;
}

export function newOAuthState() {
  const verifier = randomBytes(32).toString("base64url");
  return {
    state: randomBytes(24).toString("base64url"),
    verifier,
    challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
}

export function authorizeUrl(
  provider: OAuthProvider,
  redirectUri: string,
  state: string,
  challenge: string,
) {
  const creds = credentials(provider);
  if (!creds) return null;
  const url = new URL(
    provider === "google"
      ? "https://accounts.google.com/o/oauth2/v2/auth"
      : "https://www.facebook.com/v19.0/dialog/oauth",
  );
  url.searchParams.set("client_id", creds.id);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  if (provider === "google") {
    url.searchParams.set("scope", "openid email profile");
    url.searchParams.set("code_challenge", challenge);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("prompt", "select_account");
  } else {
    url.searchParams.set("scope", "email,public_profile");
  }
  return url.toString();
}

/** Échange le code contre le profil (identifiant, e-mail, nom). Retourne null si le fournisseur refuse. */
export async function fetchProfile(
  provider: OAuthProvider,
  code: string,
  redirectUri: string,
  verifier: string,
): Promise<OAuthProfile | null> {
  const creds = credentials(provider);
  if (!creds) return null;
  const timeout = AbortSignal.timeout(10_000);
  try {
    if (provider === "google") {
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: creds.id,
          client_secret: creds.secret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
          code_verifier: verifier,
        }),
        signal: timeout,
      });
      if (!tokenResponse.ok) return null;
      const { access_token } = (await tokenResponse.json()) as { access_token?: string };
      if (!access_token) return null;
      const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
        headers: { Authorization: `Bearer ${access_token}` },
        signal: timeout,
      });
      if (!info.ok) return null;
      const data = (await info.json()) as {
        sub?: string;
        email?: string;
        email_verified?: boolean;
        name?: string;
      };
      if (!data.sub) return null;
      return {
        id: data.sub,
        email: data.email?.toLowerCase() ?? null,
        verified: data.email_verified === true,
        name: data.name?.trim() || data.email?.split("@")[0] || "Utilisateur",
      };
    }

    const tokenUrl = new URL("https://graph.facebook.com/v19.0/oauth/access_token");
    tokenUrl.searchParams.set("client_id", creds.id);
    tokenUrl.searchParams.set("client_secret", creds.secret);
    tokenUrl.searchParams.set("redirect_uri", redirectUri);
    tokenUrl.searchParams.set("code", code);
    const tokenResponse = await fetch(tokenUrl, { signal: timeout });
    if (!tokenResponse.ok) return null;
    const { access_token } = (await tokenResponse.json()) as { access_token?: string };
    if (!access_token) return null;
    const meUrl = new URL("https://graph.facebook.com/v19.0/me");
    meUrl.searchParams.set("fields", "id,name,email");
    meUrl.searchParams.set("access_token", access_token);
    const me = await fetch(meUrl, { signal: timeout });
    if (!me.ok) return null;
    const data = (await me.json()) as { id?: string; name?: string; email?: string };
    if (!data.id) return null;
    return {
      id: data.id,
      email: data.email?.toLowerCase() ?? null,
      // Facebook ne renvoie l'e-mail que lorsqu'il est confirmé sur le compte.
      verified: Boolean(data.email),
      name: data.name?.trim() || data.email?.split("@")[0] || "Utilisateur",
    };
  } catch (error) {
    console.error("[oauth] provider request failed", provider, error);
    return null;
  }
}

/** Retrouve ou crée le compte lié au profil ; retourne null (avec un motif) s'il est impossible de le rattacher. */
export async function findOrCreateUser(
  provider: OAuthProvider,
  profile: OAuthProfile,
): Promise<{ id: string } | { error: "no_email" | "email_unverified" }> {
  const sql = await getSql();
  const [linked] = await sql<{ id: string }>`
    select id from app_users where provider = ${provider} and provider_id = ${profile.id}
  `;
  if (linked) return linked;

  if (!profile.email) return { error: "no_email" };
  if (!profile.verified) return { error: "email_unverified" };

  const [existing] = await sql<{ id: string }>`
    select id from app_users where lower(email) = ${profile.email}
  `;
  if (existing) {
    // Même adresse vérifiée par le fournisseur : on rattache la connexion sociale au compte existant.
    await sql`
      update app_users set provider = ${provider}, provider_id = ${profile.id}
      where id = ${existing.id} and provider is null
    `;
    return existing;
  }

  const id = crypto.randomUUID();
  // Mot de passe aléatoire non communiqué : ce compte se connecte uniquement via le fournisseur.
  await sql`
    insert into app_users (id, email, name, password_hash, password_salt, provider, provider_id)
    values (
      ${id}, ${profile.email}, ${profile.name.slice(0, 80)},
      ${randomBytes(64).toString("hex")}, ${randomBytes(16).toString("hex")},
      ${provider}, ${profile.id}
    )
  `;
  return { id };
}
