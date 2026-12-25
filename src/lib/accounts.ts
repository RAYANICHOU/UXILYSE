/**
 * Comptes utilisateurs : inscription, connexion, historique des audits.
 * Les fonctions serveur déclarées ici sont appelées par src/routes/compte.tsx et le header.
 * Si un compte ne se connecte pas, voir account-session.server.ts puis la table app_users.
 */
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { AuditRecord, AuditReport, SiteAudit } from "@/lib/audit-types";
import { getSql } from "@/lib/db";

const EmailSchema = z.email().max(320);
const RegisterSchema = z.object({
  email: EmailSchema,
  password: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères.").max(256),
});
const LoginSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1).max(256),
});
const IdSchema = z.object({ id: z.string().trim().min(1).max(120) });
const ClaimSchema = z.object({
  ids: z.array(z.string().trim().min(1).max(120)).max(20),
});

export type AccountAuditItem = {
  id: string;
  url: string | null;
  productName: string | null;
  score: number | null;
  imageCount: number;
  createdAt: number;
};

async function guard() {
  const { assertSameSiteRequest } = await import("./auth/isolation.server");
  assertSameSiteRequest();
  const { setResponseHeader } = await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control", "private, no-store");
}

async function requireUser() {
  const { getSessionUser } = await import("./account-session.server");
  const user = await getSessionUser();
  if (!user) throw new Error("Connectez-vous pour accéder à votre compte.");
  return user;
}

async function limited() {
  const { isRateLimited, ACCOUNT_RULES } = await import("./rate-limit.server");
  return isRateLimited((await getSql()).query, ACCOUNT_RULES);
}

export const getCurrentAccount = createServerFn({ method: "GET" }).handler(async () => {
  await guard();
  const { getSessionUser } = await import("./account-session.server");
  return { user: await getSessionUser() };
});

export const getAuthProviders = createServerFn({ method: "GET" }).handler(async () => {
  await guard();
  const { configuredProviders } = await import("./oauth.server");
  const { isMailConfigured } = await import("./mailer.server");
  return { ...configuredProviders(), emailCode: isMailConfigured() };
});

/** Nom affiché déduit de l'adresse e-mail (« alex.dupont@x.fr » devient « Alex »). */
function displayNameFromEmail(email: string) {
  const local = email.split("@")[0] ?? "";
  const first = local.split(/[._+-]/)[0]?.replace(/\d+$/, "") || local;
  const name = first.charAt(0).toUpperCase() + first.slice(1);
  return (name || "Utilisateur").slice(0, 80);
}

/** Première étape : l'e-mail correspond-il à un compte ? (limité en débit) */
export const checkAccountEmail = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ email: EmailSchema }).parse(input))
  .handler(async ({ data }) => {
    await guard();
    const sql = await getSql();
    const { isRateLimited, ACCOUNT_CHECK_RULES } = await import("./rate-limit.server");
    if (await isRateLimited(sql.query, ACCOUNT_CHECK_RULES)) {
      throw new Error("Trop de tentatives. Réessayez dans 15 minutes.");
    }
    const [row] = await sql<{ provider: string | null; has_password: boolean }>`
      select provider, (password_hash <> '') as has_password
      from app_users where lower(email) = ${data.email.trim().toLowerCase()}
    `;
    if (!row) {
      return {
        exists: false,
        hasPassword: false,
        socialOnly: null as "google" | "facebook" | null,
      };
    }
    const socialOnly =
      !row.has_password && (row.provider === "google" || row.provider === "facebook")
        ? row.provider
        : null;
    return { exists: true, hasPassword: row.has_password, socialOnly };
  });

const CodeSchema = z.object({
  email: EmailSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/),
});

function codeHash(email: string, code: string) {
  return createHash("sha256").update(`${email}|${code}`).digest("hex");
}

/** Envoie un code à 6 chiffres par e-mail (valable 10 minutes, un nouvel envoi remplace le précédent). */
export const requestLoginCode = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ email: EmailSchema }).parse(input))
  .handler(async ({ data }) => {
    await guard();
    const sql = await getSql();
    const { isRateLimited, EMAIL_CODE_RULES } = await import("./rate-limit.server");
    if (await isRateLimited(sql.query, EMAIL_CODE_RULES)) {
      throw new Error("Trop de demandes de code. Réessayez dans 15 minutes.");
    }
    const { isMailConfigured, sendMail } = await import("./mailer.server");
    if (!isMailConfigured()) throw new Error("L'envoi de code par e-mail n'est pas disponible.");

    const email = data.email.trim().toLowerCase();
    const [recent] = await sql<{ recent: boolean }>`
      select (created_at > now() - interval '30 seconds') as recent
      from login_codes where email = ${email}
    `;
    if (recent?.recent)
      throw new Error("Un code vient d'être envoyé. Patientez quelques secondes.");

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    await sql`
      insert into login_codes (email, code_hash, attempts, expires_at, created_at)
      values (${email}, ${codeHash(email, code)}, 0, now() + interval '10 minutes', now())
      on conflict (email) do update
        set code_hash = excluded.code_hash, attempts = 0,
            expires_at = excluded.expires_at, created_at = excluded.created_at
    `;
    const result = await sendMail({
      to: email,
      subject: `Votre code Uxilyse : ${code}`,
      text: `Votre code de connexion Uxilyse : ${code}\n\nIl est valable 10 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.`,
    });
    if (result.status !== "sent") {
      await sql`delete from login_codes where email = ${email}`;
      throw new Error(result.error ?? "Le code n'a pas pu être envoyé. Réessayez.");
    }
    return { sent: true };
  });

/** Vérifie le code ; connecte le compte, ou le crée si l'adresse est nouvelle. */
export const verifyLoginCode = createServerFn({ method: "POST" })
  .validator((input: unknown) => CodeSchema.parse(input))
  .handler(async ({ data }) => {
    await guard();
    if (await limited()) throw new Error("Trop de tentatives. Réessayez dans 15 minutes.");
    const sql = await getSql();
    const email = data.email.trim().toLowerCase();
    // Chaque essai est compté avant la comparaison : 5 essais maximum par code.
    const [row] = await sql<{ code_hash: string }>`
      update login_codes set attempts = attempts + 1
      where email = ${email} and expires_at > now() and attempts < 5
      returning code_hash
    `;
    const expected = Buffer.from(row?.code_hash ?? "", "hex");
    const actual = Buffer.from(codeHash(email, data.code), "hex");
    if (!row || expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw new Error("Code incorrect ou expiré.");
    }
    await sql`delete from login_codes where email = ${email}`;

    const { newSalt, startAccountSession } = await import("./account-session.server");
    let [user] = await sql<{ id: string; email: string; name: string }>`
      select id, email, name from app_users where lower(email) = ${email}
    `;
    if (!user) {
      const id = crypto.randomUUID();
      const name = displayNameFromEmail(email);
      await sql`
        insert into app_users (id, email, name, password_hash, password_salt)
        values (${id}, ${email}, ${name}, ${""}, ${newSalt()})
      `;
      user = { id, email, name };
    }
    await startAccountSession(user.id);
    return { user: { id: user.id, email: user.email, name: user.name } };
  });

export const registerAccount = createServerFn({ method: "POST" })
  .validator((input: unknown) => RegisterSchema.parse(input))
  .handler(async ({ data }) => {
    await guard();
    if (await limited()) throw new Error("Trop de tentatives. Réessayez dans 15 minutes.");
    const { hashPassword, newSalt, startAccountSession } = await import("./account-session.server");
    const sql = await getSql();
    const email = data.email.trim().toLowerCase();
    const [existing] = await sql`select id from app_users where lower(email) = ${email}`;
    if (existing) throw new Error("Un compte existe déjà avec cet e-mail. Connectez-vous.");

    const id = crypto.randomUUID();
    const name = displayNameFromEmail(email);
    const salt = newSalt();
    await sql`
      insert into app_users (id, email, name, password_hash, password_salt)
      values (${id}, ${email}, ${name}, ${await hashPassword(data.password, salt)}, ${salt})
    `;
    await startAccountSession(id);
    return { user: { id, email, name } };
  });

export const loginAccount = createServerFn({ method: "POST" })
  .validator((input: unknown) => LoginSchema.parse(input))
  .handler(async ({ data }) => {
    await guard();
    if (await limited()) throw new Error("Trop de tentatives. Réessayez dans 15 minutes.");
    const { hashPassword, passwordMatches, startAccountSession } =
      await import("./account-session.server");
    const sql = await getSql();
    const [record] = await sql<{
      id: string;
      email: string;
      name: string;
      password_hash: string;
      password_salt: string;
    }>`
      select id, email, name, password_hash, password_salt
      from app_users where lower(email) = ${data.email.trim().toLowerCase()}
    `;
    // Même coût de calcul que le compte existe ou non, pour ne pas révéler les e-mails connus.
    const ok = record
      ? await passwordMatches(data.password, record.password_salt, record.password_hash)
      : (await hashPassword(data.password, "00000000000000000000000000000000"), false);
    if (!record || !ok) throw new Error("E-mail ou mot de passe incorrect.");
    await startAccountSession(record.id);
    return { user: { id: record.id, email: record.email, name: record.name } };
  });

export const logoutAccount = createServerFn({ method: "POST" }).handler(async () => {
  await guard();
  const { endAccountSession } = await import("./account-session.server");
  await endAccountSession();
  return { user: null };
});

export const listMyAudits = createServerFn({ method: "GET" }).handler(async () => {
  await guard();
  const user = await requireUser();
  const sql = await getSql();
  const rows = await sql<{
    id: string;
    url: string | null;
    product_name: string | null;
    score: number | null;
    image_count: number;
    created_at: string;
  }>`
    select id, url, product_name, score, image_count, created_at::text
    from user_audits where user_id = ${user.id}
    order by created_at desc limit 200
  `;
  return rows.map((row): AccountAuditItem => ({
    id: row.id,
    url: row.url,
    productName: row.product_name,
    score: row.score,
    imageCount: row.image_count,
    createdAt: new Date(row.created_at).getTime(),
  }));
});

export const getMyAudit = createServerFn({ method: "GET" })
  .validator((input: unknown) => IdSchema.parse(input))
  .handler(async ({ data }): Promise<AuditRecord> => {
    await guard();
    const user = await requireUser();
    const sql = await getSql();
    const [row] = await sql<{
      id: string;
      url: string | null;
      image_count: number;
      report: AuditReport;
      site: SiteAudit | null;
      created_at: string;
    }>`
      select id, url, image_count, report, site, created_at::text
      from user_audits where id = ${data.id} and user_id = ${user.id}
    `;
    if (!row) throw new Error("Cet audit n'existe plus.");
    return {
      id: row.id,
      serverId: row.id,
      createdAt: new Date(row.created_at).getTime(),
      url: row.url ?? undefined,
      imageCount: row.image_count,
      report: row.report,
      site: row.site ?? undefined,
    };
  });

export const deleteMyAudit = createServerFn({ method: "POST" })
  .validator((input: unknown) => IdSchema.parse(input))
  .handler(async ({ data }) => {
    await guard();
    const user = await requireUser();
    const sql = await getSql();
    await sql`delete from user_audits where id = ${data.id} and user_id = ${user.id}`;
    return { id: data.id };
  });

/** Rattache à l'utilisateur connecté des audits faits avant sa connexion (si encore conservés). */
export const claimAudits = createServerFn({ method: "POST" })
  .validator((input: unknown) => ClaimSchema.parse(input))
  .handler(async ({ data }) => {
    await guard();
    const user = await requireUser();
    if (data.ids.length === 0) return { claimed: 0 };
    const sql = await getSql();
    const rows = await sql<{ id: string }>`
      insert into user_audits (id, user_id, url, image_count, product_name, score, report, site, created_at)
      select id, ${user.id}::text, url, image_count, product_name, score, report, site, created_at
      from audit_requests
      where id in (select jsonb_array_elements_text(${JSON.stringify(data.ids)}::jsonb)) and status = 'succeeded' and report is not null
      on conflict (id) do nothing
      returning id
    `;
    return { claimed: rows.length };
  });
