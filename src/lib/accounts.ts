/**
 * Comptes utilisateurs : inscription, connexion, historique des audits.
 * Les fonctions serveur déclarées ici sont appelées par src/routes/compte.tsx et le header.
 * Si un compte ne se connecte pas, voir account-session.server.ts puis la table app_users.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { AuditRecord, AuditReport, SiteAudit } from "@/lib/audit-types";
import { getSql } from "@/lib/db";

const EmailSchema = z.email().max(320);
const RegisterSchema = z.object({
  email: EmailSchema,
  name: z.string().trim().min(2, "Indiquez votre nom.").max(80),
  profession: z.string().trim().min(2, "Indiquez votre profession.").max(80),
  password: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères.").max(256),
});
const ProfileSchema = z.object({
  name: z.string().trim().min(2, "Indiquez votre nom.").max(80),
  profession: z.string().trim().min(2, "Indiquez votre profession.").max(80),
});
const LoginSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1).max(256),
});
const RequestResetSchema = z.object({ email: EmailSchema });
const ResetPasswordSchema = z.object({
  email: EmailSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Le code compte 6 chiffres."),
  password: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères.").max(256),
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
  return configuredProviders();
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
        socialOnly: null as "google" | "facebook" | null,
      };
    }
    const socialOnly =
      !row.has_password && (row.provider === "google" || row.provider === "facebook")
        ? row.provider
        : null;
    return { exists: true, socialOnly };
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
    const name = data.name.replace(/\s+/g, " ").trim() || displayNameFromEmail(email);
    const profession = data.profession.replace(/\s+/g, " ").trim();
    const salt = newSalt();
    await sql`
      insert into app_users (id, email, name, profession, password_hash, password_salt)
      values (${id}, ${email}, ${name}, ${profession}, ${await hashPassword(data.password, salt)}, ${salt})
    `;
    await startAccountSession(id);
    return { user: { id, email, name, profession } };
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
      profession: string;
      password_hash: string;
      password_salt: string;
    }>`
      select id, email, name, profession, password_hash, password_salt
      from app_users where lower(email) = ${data.email.trim().toLowerCase()}
    `;
    // Même coût de calcul que le compte existe ou non, pour ne pas révéler les e-mails connus.
    const ok = record
      ? await passwordMatches(data.password, record.password_salt, record.password_hash)
      : (await hashPassword(data.password, "00000000000000000000000000000000"), false);
    if (!record || !ok) throw new Error("E-mail ou mot de passe incorrect.");
    await startAccountSession(record.id);
    return {
      user: {
        id: record.id,
        email: record.email,
        name: record.name,
        profession: record.profession,
      },
    };
  });

/**
 * Mot de passe oublié, étape 1 : envoie un code à 6 chiffres par e-mail.
 * La réponse est la même que l'adresse ait un compte ou non.
 */
export const requestPasswordReset = createServerFn({ method: "POST" })
  .validator((input: unknown) => RequestResetSchema.parse(input))
  .handler(async ({ data }) => {
    await guard();
    const { isMailConfigured, sendMail } = await import("./mailer.server");
    if (!isMailConfigured()) {
      throw new Error(
        "L'envoi d'e-mails n'est pas disponible pour le moment. Écrivez-nous via « Nous contacter ».",
      );
    }
    const sql = await getSql();
    const { isRateLimited, PASSWORD_RESET_RULES } = await import("./rate-limit.server");
    if (await isRateLimited(sql.query, PASSWORD_RESET_RULES)) {
      throw new Error("Trop de demandes. Réessayez dans une heure.");
    }
    const email = data.email.trim().toLowerCase();
    const [user] = await sql<{
      id: string;
    }>`select id from app_users where lower(email) = ${email}`;
    if (user) {
      const { issueResetCode, resetRecentlySent, RESET_CODE_MINUTES } =
        await import("./reset-code");
      if (!(await resetRecentlySent(sql.query, email))) {
        const code = await issueResetCode(sql.query, email, process.env.ADMIN_SESSION_SECRET ?? "");
        await sendMail({
          to: email,
          subject: "Votre code Uxilyse",
          text: `Votre code pour choisir un nouveau mot de passe : ${code}\n\nIl est valable ${RESET_CODE_MINUTES} minutes et ne sert qu'une fois.\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.\n\nUxilyse`,
        });
      }
    }
    return { sent: true };
  });

/** Mot de passe oublié, étape 2 : le code juste permet de choisir un nouveau mot de passe. */
export const resetPassword = createServerFn({ method: "POST" })
  .validator((input: unknown) => ResetPasswordSchema.parse(input))
  .handler(async ({ data }) => {
    await guard();
    if (await limited()) throw new Error("Trop de tentatives. Réessayez dans 15 minutes.");
    const sql = await getSql();
    const email = data.email.trim().toLowerCase();
    const { consumeResetCode } = await import("./reset-code");
    const ok = await consumeResetCode(
      sql.query,
      email,
      data.code,
      process.env.ADMIN_SESSION_SECRET ?? "",
    );
    if (!ok) throw new Error("Code incorrect ou expiré. Demandez un nouveau code.");
    const [user] = await sql<{ id: string; name: string; profession: string }>`
      select id, name, profession from app_users where lower(email) = ${email}
    `;
    if (!user) throw new Error("Code incorrect ou expiré. Demandez un nouveau code.");
    const { hashPassword, newSalt, startAccountSession } = await import("./account-session.server");
    const salt = newSalt();
    await sql`
      update app_users
      set password_hash = ${await hashPassword(data.password, salt)}, password_salt = ${salt}
      where id = ${user.id}
    `;
    // Les anciennes sessions (peut-être celles d'une personne qui avait le mot de passe) sont révoquées.
    await sql`delete from app_sessions where user_id = ${user.id}`;
    await startAccountSession(user.id);
    return { user: { id: user.id, email, name: user.name, profession: user.profession } };
  });

/** Complète ou corrige le nom et la profession du compte connecté. */
export const updateMyProfile = createServerFn({ method: "POST" })
  .validator((input: unknown) => ProfileSchema.parse(input))
  .handler(async ({ data }) => {
    await guard();
    const user = await requireUser();
    const sql = await getSql();
    const name = data.name.replace(/\s+/g, " ").trim();
    const profession = data.profession.replace(/\s+/g, " ").trim();
    await sql`update app_users set name = ${name}, profession = ${profession} where id = ${user.id}`;
    return { user: { id: user.id, email: user.email, name, profession } };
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
