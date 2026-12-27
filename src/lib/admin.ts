import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isAdminConfigValid } from "@/lib/admin-config";
import { AUDIT_RETENTION_DAYS, deleteAuditsByIds } from "@/lib/admin-audit-maintenance";
import {
  getContactFormEnabled,
  getKpiResetAt,
  setContactFormEnabled,
  setKpiResetAt,
} from "@/lib/admin-workspace-settings";
import { dbSource, getSql } from "@/lib/db";
import type { AuditReport, SiteAudit } from "@/lib/audit-types";
import { FUNNEL_STEPS } from "@/lib/analytics-events";

const ADMIN_COOKIE = "__Host-uxilyse-admin";
const SESSION_SECONDS = 8 * 60 * 60;
const PAGE_SIZE = 50;

const LoginSchema = z.object({
  username: z.string().trim().min(1).max(80),
  password: z.string().min(1).max(256),
});
const UpdateCredentialsSchema = z.object({
  currentPassword: z.string().min(1).max(256),
  username: z.string().trim().min(3).max(80),
  newPassword: z
    .string()
    .refine((password) => password.trim().length > 0, "Le mot de passe ne peut pas être vide.")
    .max(256),
});
const UpdateWorkspaceSettingsSchema = z.object({
  contactFormEnabled: z.boolean(),
});
const UpdateAdminLeadSchema = z.object({
  id: z.string().min(1).max(120),
  source: z.enum(["contact", "designer"]),
  salesStatus: z.enum(["new", "contacted", "qualified", "won", "lost"]),
  salesNote: z.string().max(2_000),
});
const SetMessageReadSchema = z.object({
  id: z.string().min(1).max(120),
  source: z.enum(["contact", "designer"]),
  read: z.boolean(),
});
const ReplySchema = z.object({
  id: z.string().min(1).max(120),
  source: z.enum(["contact", "designer"]),
  subject: z.string().trim().min(1, "Indiquez un objet.").max(200),
  body: z.string().trim().min(1, "Écrivez votre réponse.").max(5_000),
});
const RepliesSchema = z.object({
  id: z.string().min(1).max(120),
  source: z.enum(["contact", "designer"]),
});
const DashboardSchema = z.object({
  section: z.enum(["audits", "messages"]).default("audits"),
  offset: z.number().int().min(0).max(100_000).default(0),
  search: z.string().trim().max(120).default(""),
  auditStatus: z.enum(["all", "pending", "succeeded", "failed"]).default("all"),
  messageSource: z.enum(["all", "contact", "designer"]).default("all"),
  salesStatus: z.enum(["all", "new", "contacted", "qualified", "won", "lost"]).default("all"),
});
const DeleteAdminAuditsSchema = z.object({
  ids: z
    .array(z.string().trim().min(1).max(120))
    .min(1, "Sélectionnez au moins un audit à supprimer.")
    .max(PAGE_SIZE, `Vous ne pouvez sélectionner que ${PAGE_SIZE} audits à la fois.`)
    .refine((ids) => new Set(ids).size === ids.length, "La sélection contient des doublons."),
});

export type AdminAuditItem = {
  id: string;
  url: string | null;
  imageCount: number;
  status: "pending" | "succeeded" | "failed";
  durationMs: number | null;
  score: number | null;
  productName: string | null;
  report: AuditReport | null;
  site: SiteAudit | null;
  errorKind: string | null;
  errorMessage: string | null;
  /** Cause technique (code de audit-diagnostics) et détail, réservés à l'administration. */
  errorCause: string | null;
  errorDetail: string | null;
  createdAt: string;
};

export type AdminMessageItem = {
  id: string;
  source: "contact" | "designer";
  name: string | null;
  email: string | null;
  message: string;
  designerId: string | null;
  salesStatus: AdminSalesStatus;
  salesNote: string;
  read: boolean;
  createdAt: string;
};

export type AdminReplyItem = {
  id: string;
  subject: string;
  body: string;
  toEmail: string;
  status: "sent" | "failed" | "saved";
  error: string | null;
  createdAt: string;
};

export type AdminFunnelData = {
  days: number;
  steps: { name: string; label: string; sessions: number; events: number }[];
  extras: {
    audit_failed: number;
    audit_cancelled: number;
    share_created: number;
    report_emailed: number;
  };
  ctaSources: { source: string; clicks: number }[];
  leads: {
    id: string;
    email: string;
    url: string | null;
    score: number | null;
    followUp: boolean;
    status: "sent" | "saved" | "failed";
    createdAt: string;
  }[];
  leadsTotal: number;
};

export type AdminSalesStatus = "new" | "contacted" | "qualified" | "won" | "lost";

export type AdminDashboardData = {
  counts: {
    audits: number;
    successfulAudits: number;
    pendingAudits: number;
    failedAudits: number;
    messages: number;
    unreadMessages: number;
  };
  section: "audits" | "messages";
  offset: number;
  pageSize: number;
  totalItems: number;
  items: AdminAuditItem[] | AdminMessageItem[];
  /** Date de remise à zéro des compteurs d'audits (null : jamais). */
  kpiResetAt: string | null;
};

export type AdminSettingsData = {
  username: string;
  contactFormEnabled: boolean;
  openRouterConfigured: boolean;
  emailConfigured: boolean;
  databaseSource: "neon" | "pglite";
  auditRetentionDays: number;
  sessionDurationHours: number;
};

function isAdminConfigured() {
  return isAdminConfigValid(process.env.ADMIN_PASSWORD, process.env.ADMIN_SESSION_SECRET);
}

function bootstrapUsername() {
  return process.env.ADMIN_USERNAME?.trim() || "admin";
}

function bootstrapPassword() {
  return process.env.ADMIN_PASSWORD;
}

async function sessionSecret() {
  const configured = process.env.ADMIN_SESSION_SECRET?.trim();
  if (!configured) throw new Error("ADMIN_SESSION_SECRET must be configured.");
  return configured;
}

async function getCredentialRecord() {
  const sql = await getSql();
  const [record] = await sql<{
    username: string;
    password_hash: string;
    password_salt: string;
    session_version: number;
  }>`
    select username, password_hash, password_salt, session_version
    from admin_credentials
    where id = 'admin'
  `;
  return record ?? null;
}

async function hashPassword(password: string, salt: string) {
  const { scrypt } = await import("node:crypto");
  return new Promise<string>((resolve, reject) => {
    scrypt(password, salt, 64, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(derivedKey.toString("hex"));
    });
  });
}

async function passwordMatches(password: string, salt: string, passwordHash: string) {
  const { timingSafeEqual } = await import("node:crypto");
  const actual = Buffer.from(await hashPassword(password, salt), "hex");
  const expected = Buffer.from(passwordHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function credentialMatches(username: string, password: string) {
  const record = await getCredentialRecord();
  if (record) {
    return (
      (await secureEqual(username, record.username)) &&
      passwordMatches(password, record.password_salt, record.password_hash)
    );
  }

  const initialPassword = bootstrapPassword();
  if (!initialPassword || !(await secureEqual(username, bootstrapUsername()))) return false;
  return secureEqual(password, initialPassword);
}

async function persistCredentials(username: string, password: string) {
  const { randomBytes } = await import("node:crypto");
  const salt = randomBytes(16).toString("hex");
  const passwordHash = await hashPassword(password, salt);
  const sql = await getSql();
  await sql`
    insert into admin_credentials (id, username, password_hash, password_salt)
    values ('admin', ${username}, ${passwordHash}, ${salt})
    on conflict (id) do update
      set username = excluded.username,
          password_hash = excluded.password_hash,
          password_salt = excluded.password_salt,
          session_version = admin_credentials.session_version + 1,
          updated_at = current_timestamp
  `;
}

async function sign(payload: string, secret: string): Promise<string> {
  const { createHmac } = await import("node:crypto");
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

async function secureEqual(left: string, right: string): Promise<boolean> {
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

async function setAdminSession(sessionVersion: number) {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const { randomUUID } = await import("node:crypto");
  const payload = `${expiresAt}.${sessionVersion}.${randomUUID()}`;
  const token = `${payload}.${await sign(payload, await sessionSecret())}`;
  const { setCookie } = await import("@tanstack/react-start/server");
  setCookie(ADMIN_COOKIE, token, {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    maxAge: SESSION_SECONDS,
  });
}

async function hasAdminSession(): Promise<boolean> {
  if (!isAdminConfigured()) return false;
  const { getCookie } = await import("@tanstack/react-start/server");
  const value = getCookie(ADMIN_COOKIE);
  if (!value) return false;

  const [expiresAt, versionValue, nonce, signature, extra] = value.split(".");
  if (!expiresAt || !versionValue || !nonce || !signature || extra !== undefined) return false;
  const expiry = Number(expiresAt);
  if (!Number.isSafeInteger(expiry) || expiry <= Math.floor(Date.now() / 1000)) return false;
  const sessionVersion = Number(versionValue);
  if (!Number.isSafeInteger(sessionVersion) || sessionVersion < 1) return false;

  const record = await getCredentialRecord();
  if (!record || record.session_version !== sessionVersion) return false;
  const expected = await sign(`${expiresAt}.${versionValue}.${nonce}`, await sessionSecret());
  return secureEqual(signature, expected);
}

async function assertSameSite() {
  const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
  assertSameSiteRequest();
}

/** Garde commune des fonctions serveur d'administration (même site, session valide, pas de cache). */
export async function requireAdminSession() {
  await assertSameSite();
  if (!(await hasAdminSession())) throw new Error("Accès administrateur requis.");
  const { setResponseHeader } = await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control", "private, no-store");
}

export const getAdminStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { setResponseHeader } = await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control", "private, no-store");
  return {
    configured: isAdminConfigured(),
    authenticated: await hasAdminSession(),
  };
});

export const loginAdmin = createServerFn({ method: "POST" })
  .validator((input: unknown) => LoginSchema.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    if (!isAdminConfigured()) {
      throw new Error(
        "L'accès administrateur n'est pas configuré côté serveur. Ajoutez ADMIN_PASSWORD et ADMIN_SESSION_SECRET.",
      );
    }

    const { isRateLimited, LOGIN_RULES } = await import("./rate-limit.server");
    if (await isRateLimited((await getSql()).query, LOGIN_RULES)) {
      throw new Error("Trop de tentatives de connexion. Réessayez dans 15 minutes.");
    }

    if (!(await credentialMatches(data.username, data.password))) {
      throw new Error("Mot de passe incorrect.");
    }

    let record = await getCredentialRecord();
    if (!record) {
      await persistCredentials(data.username, data.password);
      record = await getCredentialRecord();
    }
    if (!record) throw new Error("Impossible de charger les identifiants administrateur.");
    await setAdminSession(record.session_version);
    return { authenticated: true, username: record.username };
  });

export const getAdminSettings = createServerFn({ method: "GET" }).handler(async () => {
  await assertSameSite();
  if (!(await hasAdminSession())) throw new Error("Accès administrateur requis.");
  const { setResponseHeader } = await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control", "private, no-store");
  const record = await getCredentialRecord();
  const sql = await getSql();
  return {
    username: record?.username ?? bootstrapUsername(),
    contactFormEnabled: await getContactFormEnabled(sql.query),
    openRouterConfigured: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
    emailConfigured: (await import("./mailer.server")).isMailConfigured(),
    databaseSource: dbSource,
    auditRetentionDays: AUDIT_RETENTION_DAYS,
    sessionDurationHours: SESSION_SECONDS / 60 / 60,
  } satisfies AdminSettingsData;
});

export const updateAdminCredentials = createServerFn({ method: "POST" })
  .validator((input: unknown) => UpdateCredentialsSchema.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    if (!(await hasAdminSession())) throw new Error("Accès administrateur requis.");
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    const record = await getCredentialRecord();
    if (!(await credentialMatches(record?.username ?? bootstrapUsername(), data.currentPassword))) {
      throw new Error("Le mot de passe actuel est incorrect.");
    }
    await persistCredentials(data.username, data.newPassword);
    const updatedRecord = await getCredentialRecord();
    if (!updatedRecord) throw new Error("Impossible de charger les identifiants administrateur.");
    await setAdminSession(updatedRecord.session_version);
    return { username: data.username };
  });

export const updateAdminWorkspaceSettings = createServerFn({ method: "POST" })
  .validator((input: unknown) => UpdateWorkspaceSettingsSchema.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    if (!(await hasAdminSession())) throw new Error("Accès administrateur requis.");
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    const sql = await getSql();
    return {
      contactFormEnabled: await setContactFormEnabled(sql.query, data.contactFormEnabled),
    };
  });

export const logoutAdmin = createServerFn({ method: "POST" }).handler(async () => {
  await assertSameSite();
  const { setCookie } = await import("@tanstack/react-start/server");
  setCookie(ADMIN_COOKIE, "", {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    maxAge: 0,
  });
  return { authenticated: false };
});

export const deleteAdminAudits = createServerFn({ method: "POST" })
  .validator((input: unknown) => DeleteAdminAuditsSchema.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    if (!(await hasAdminSession())) throw new Error("Accès administrateur requis.");
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    const sql = await getSql();
    const deletedAudits = await deleteAuditsByIds(sql.query, data.ids);
    return { deletedIds: deletedAudits.map((audit) => audit.id) };
  });

export const resetAdminKpis = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ reset: z.boolean() }).parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    if (!(await hasAdminSession())) throw new Error("Accès administrateur requis.");
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    const sql = await getSql();
    return { kpiResetAt: await setKpiResetAt(sql.query, data.reset) };
  });

const AuditGroupSchema = z.object({
  group: z.enum(["failed", "succeeded", "older7", "filtered"]),
  search: z.string().trim().max(120).default(""),
  auditStatus: z.enum(["all", "pending", "succeeded", "failed"]).default("all"),
});

/** Nombre d'audits dans chaque groupe de sélection rapide (selon les filtres affichés). */
export const getAdminAuditGroups = createServerFn({ method: "GET" })
  .validator((input: unknown) => AuditGroupSchema.omit({ group: true }).parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    if (!(await hasAdminSession())) throw new Error("Accès administrateur requis.");
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    const sql = await getSql();
    const search = data.search.toLocaleLowerCase("fr-FR");
    const [row] = await sql<{
      failed: number;
      succeeded: number;
      older7: number;
      filtered: number;
    }>`
      select
        count(*) filter (where status = 'failed')::int as failed,
        count(*) filter (where status = 'succeeded')::int as succeeded,
        count(*) filter (where created_at < now() - interval '7 days')::int as older7,
        count(*) filter (
          where (${data.auditStatus}::text = 'all' or status = ${data.auditStatus}::text)
            and (
              ${search}::text = ''
              or position(${search} in lower(coalesce(product_name, ''))) > 0
              or position(${search} in lower(coalesce(url, ''))) > 0
              or position(${search} in lower(coalesce(error_kind, ''))) > 0
              or position(${search} in lower(coalesce(id, ''))) > 0
            )
        )::int as filtered
      from audit_requests
    `;
    return {
      failed: row?.failed ?? 0,
      succeeded: row?.succeeded ?? 0,
      older7: row?.older7 ?? 0,
      filtered: row?.filtered ?? 0,
    };
  });

/** Supprime tout un groupe d'audits (échoués, réussis, anciens, ou tout le filtre en cours). */
export const deleteAdminAuditGroup = createServerFn({ method: "POST" })
  .validator((input: unknown) => AuditGroupSchema.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    if (!(await hasAdminSession())) throw new Error("Accès administrateur requis.");
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    const sql = await getSql();
    const search = data.search.toLocaleLowerCase("fr-FR");
    const deleted =
      data.group === "failed"
        ? await sql<{ id: string }>`delete from audit_requests where status = 'failed' returning id`
        : data.group === "succeeded"
          ? await sql<{
              id: string;
            }>`delete from audit_requests where status = 'succeeded' returning id`
          : data.group === "older7"
            ? await sql<{ id: string }>`
                delete from audit_requests where created_at < now() - interval '7 days' returning id
              `
            : await sql<{ id: string }>`
                delete from audit_requests
                where (${data.auditStatus}::text = 'all' or status = ${data.auditStatus}::text)
                  and (
                    ${search}::text = ''
                    or position(${search} in lower(coalesce(product_name, ''))) > 0
                    or position(${search} in lower(coalesce(url, ''))) > 0
                    or position(${search} in lower(coalesce(error_kind, ''))) > 0
                    or position(${search} in lower(coalesce(id, ''))) > 0
                  )
                returning id
              `;
    return { deletedCount: deleted.length };
  });

export const updateAdminLead = createServerFn({ method: "POST" })
  .validator((input: unknown) => UpdateAdminLeadSchema.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    if (!(await hasAdminSession())) throw new Error("Accès administrateur requis.");
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    const sql = await getSql();
    const updated =
      data.source === "contact"
        ? await sql`
            update contact_requests
            set sales_status = ${data.salesStatus}, sales_note = ${data.salesNote}
            where id = ${data.id}
            returning id
          `
        : await sql`
            update designer_contact_requests
            set sales_status = ${data.salesStatus}, sales_note = ${data.salesNote}
            where id = ${data.id}
            returning id
          `;
    if (updated.length === 0) throw new Error("Cette demande n’existe plus.");
    return { ...data };
  });

export const setAdminMessageRead = createServerFn({ method: "POST" })
  .validator((input: unknown) => SetMessageReadSchema.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    if (!(await hasAdminSession())) throw new Error("Accès administrateur requis.");
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    const sql = await getSql();
    // Marquer « lu » ne touche que les messages encore non lus : l'horodatage de la
    // première lecture est conservé et l'appel est sans effet s'il est répété.
    const updated =
      data.source === "contact"
        ? await sql`
            update contact_requests
            set read_at = case when ${data.read}::boolean then coalesce(read_at, now()) else null end
            where id = ${data.id}
            returning id
          `
        : await sql`
            update designer_contact_requests
            set read_at = case when ${data.read}::boolean then coalesce(read_at, now()) else null end
            where id = ${data.id}
            returning id
          `;
    if (updated.length === 0) throw new Error("Ce message n’existe plus.");
    const [counts] = await sql<{ unread: number }>`
      select (
        (select count(*) from contact_requests where read_at is null) +
        (select count(*) from designer_contact_requests where read_at is null)
      )::int as unread
    `;
    return { id: data.id, read: data.read, unreadMessages: counts?.unread ?? 0 };
  });

async function loadReplies(source: "contact" | "designer", id: string) {
  const sql = await getSql();
  const rows = await sql<{
    id: string;
    subject: string;
    body: string;
    to_email: string;
    status: AdminReplyItem["status"];
    error: string | null;
    created_at: string;
  }>`
    select id, subject, body, to_email, status, error, created_at::text
    from message_replies
    where source = ${source} and message_id = ${id}
    order by created_at asc
  `;
  return rows.map((row): AdminReplyItem => ({
    id: row.id,
    subject: row.subject,
    body: row.body,
    toEmail: row.to_email,
    status: row.status,
    error: row.error,
    createdAt: row.created_at,
  }));
}

export const getAdminMessageReplies = createServerFn({ method: "GET" })
  .validator((input: unknown) => RepliesSchema.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    if (!(await hasAdminSession())) throw new Error("Accès administrateur requis.");
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    return loadReplies(data.source, data.id);
  });

export const replyToAdminMessage = createServerFn({ method: "POST" })
  .validator((input: unknown) => ReplySchema.parse(input))
  .handler(async ({ data }) => {
    await assertSameSite();
    if (!(await hasAdminSession())) throw new Error("Accès administrateur requis.");
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    const sql = await getSql();

    const [target] =
      data.source === "contact"
        ? await sql<{
            email: string | null;
          }>`select email from contact_requests where id = ${data.id}`
        : await sql<{
            email: string | null;
          }>`select email from designer_contact_requests where id = ${data.id}`;
    if (!target) throw new Error("Ce message n’existe plus.");
    const toEmail = target.email?.trim();
    if (!toEmail) throw new Error("Ce message n'a pas d'adresse e-mail : impossible de répondre.");

    const { sendMail } = await import("./mailer.server");
    const result = await sendMail({
      to: toEmail,
      subject: data.subject,
      text: data.body,
      replyTo: process.env.MAIL_REPLY_TO?.trim() || undefined,
    });

    await sql`
      insert into message_replies (id, source, message_id, to_email, subject, body, status, error)
      values (
        ${crypto.randomUUID()}, ${data.source}, ${data.id}, ${toEmail},
        ${data.subject}, ${data.body}, ${result.status}, ${result.error ?? null}
      )
    `;

    // Une réponse envoyée ou enregistrée marque le message comme lu et le prospect comme contacté.
    if (result.status !== "failed") {
      if (data.source === "contact") {
        await sql`
          update contact_requests
          set read_at = coalesce(read_at, now()),
              sales_status = case when sales_status = 'new' then 'contacted' else sales_status end
          where id = ${data.id}
        `;
      } else {
        await sql`
          update designer_contact_requests
          set read_at = coalesce(read_at, now()),
              sales_status = case when sales_status = 'new' then 'contacted' else sales_status end
          where id = ${data.id}
        `;
      }
    }
    const [counts] = await sql<{ unread: number }>`
      select (
        (select count(*) from contact_requests where read_at is null) +
        (select count(*) from designer_contact_requests where read_at is null)
      )::int as unread
    `;
    return {
      status: result.status,
      error: result.error ?? null,
      replies: await loadReplies(data.source, data.id),
      unreadMessages: counts?.unread ?? 0,
    };
  });

export const getAdminFunnel = createServerFn({ method: "GET" })
  .validator((input: unknown) =>
    z
      .object({ days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30) })
      .parse(input ?? {}),
  )
  .handler(async ({ data }): Promise<AdminFunnelData> => {
    await assertSameSite();
    if (!(await hasAdminSession())) throw new Error("Accès administrateur requis.");
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    const sql = await getSql();
    const days = data.days;
    const rows = await sql<{ name: string; events: number; sessions: number }>`
      select name, count(*)::int as events, count(distinct session_id)::int as sessions
      from funnel_events
      where created_at > now() - make_interval(days => ${days}::int)
      group by name
    `;
    const byName = new Map(rows.map((row) => [row.name, row]));
    const count = (name: string) => byName.get(name)?.events ?? 0;
    const cta = await sql<{ source: string | null; clicks: number }>`
      select props->>'where' as source, count(*)::int as clicks
      from funnel_events
      where name = 'cta_clicked' and created_at > now() - make_interval(days => ${days}::int)
      group by 1 order by clicks desc
    `;
    const leads = await sql<{
      id: string;
      email: string;
      url: string | null;
      score: number | null;
      follow_up: boolean;
      status: "sent" | "saved" | "failed";
      created_at: string;
    }>`
      select id, email, url, score, follow_up, status, created_at::text
      from report_leads order by created_at desc limit 50
    `;
    const [leadCount] = await sql<{
      total: number;
    }>`select count(*)::int as total from report_leads`;
    return {
      days,
      steps: FUNNEL_STEPS.map((step) => ({
        name: step.name,
        label: step.label,
        sessions: byName.get(step.name)?.sessions ?? 0,
        events: count(step.name),
      })),
      extras: {
        audit_failed: count("audit_failed"),
        audit_cancelled: count("audit_cancelled"),
        share_created: count("share_created"),
        report_emailed: count("report_emailed"),
      },
      ctaSources: cta.map((row) => ({ source: row.source ?? "autre", clicks: row.clicks })),
      leads: leads.map((row) => ({
        id: row.id,
        email: row.email,
        url: row.url,
        score: row.score,
        followUp: row.follow_up,
        status: row.status,
        createdAt: row.created_at,
      })),
      leadsTotal: leadCount?.total ?? 0,
    };
  });

export const getAdminDashboard = createServerFn({ method: "GET" })
  .validator((input: unknown) => DashboardSchema.parse(input))
  .handler(async ({ data }): Promise<AdminDashboardData> => {
    await assertSameSite();
    if (!(await hasAdminSession())) throw new Error("Accès administrateur requis.");

    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    const sql = await getSql();

    const [counts] = await sql<{
      audits: number;
      successful_audits: number;
      pending_audits: number;
      failed_audits: number;
      messages: number;
      unread_messages: number;
    }>`
      select
        (select count(*)::int from audit_requests where created_at >= coalesce((select kpi_reset_at from admin_workspace_settings where id = 'default'), '-infinity'::timestamptz)) as audits,
        (select count(*)::int from audit_requests where status = 'succeeded' and created_at >= coalesce((select kpi_reset_at from admin_workspace_settings where id = 'default'), '-infinity'::timestamptz)) as successful_audits,
        (select count(*)::int from audit_requests where status = 'pending' and created_at >= coalesce((select kpi_reset_at from admin_workspace_settings where id = 'default'), '-infinity'::timestamptz)) as pending_audits,
        (select count(*)::int from audit_requests where status = 'failed' and created_at >= coalesce((select kpi_reset_at from admin_workspace_settings where id = 'default'), '-infinity'::timestamptz)) as failed_audits,
        (
          (select count(*) from contact_requests) +
          (select count(*) from designer_contact_requests)
        )::int as messages,
        (
          (select count(*) from contact_requests where read_at is null) +
          (select count(*) from designer_contact_requests where read_at is null)
        )::int as unread_messages
    `;

    if (data.section === "audits") {
      const search = data.search.toLocaleLowerCase("fr-FR");
      const [total] = await sql<{ total: number }>`
        select count(*)::int as total
        from audit_requests
        where (${data.auditStatus}::text = 'all' or status = ${data.auditStatus}::text)
          and (
            ${search}::text = ''
            or position(${search} in lower(coalesce(product_name, ''))) > 0
            or position(${search} in lower(coalesce(url, ''))) > 0
            or position(${search} in lower(coalesce(error_kind, ''))) > 0
            or position(${search} in lower(coalesce(id, ''))) > 0
          )
      `;
      const items = await sql<{
        id: string;
        url: string | null;
        image_count: number;
        status: AdminAuditItem["status"];
        duration_ms: number | null;
        score: number | null;
        product_name: string | null;
        report: AuditReport | null;
        site: SiteAudit | null;
        error_kind: string | null;
        error_message: string | null;
        error_cause: string | null;
        error_detail: string | null;
        created_at: string;
      }>`
        select id, url, image_count, status, duration_ms, score, product_name, report, site,
          error_kind, error_message, error_cause, error_detail, created_at::text
        from audit_requests
        where (${data.auditStatus}::text = 'all' or status = ${data.auditStatus}::text)
          and (
            ${search}::text = ''
            or position(${search} in lower(coalesce(product_name, ''))) > 0
            or position(${search} in lower(coalesce(url, ''))) > 0
            or position(${search} in lower(coalesce(error_kind, ''))) > 0
            or position(${search} in lower(coalesce(id, ''))) > 0
          )
        order by created_at desc, id desc
        limit ${PAGE_SIZE} offset ${data.offset}
      `;
      return {
        counts: {
          audits: counts?.audits ?? 0,
          successfulAudits: counts?.successful_audits ?? 0,
          pendingAudits: counts?.pending_audits ?? 0,
          failedAudits: counts?.failed_audits ?? 0,
          messages: counts?.messages ?? 0,
          unreadMessages: counts?.unread_messages ?? 0,
        },
        kpiResetAt: await getKpiResetAt(sql.query),
        section: data.section,
        offset: data.offset,
        pageSize: PAGE_SIZE,
        totalItems: total?.total ?? 0,
        items: items.map((item) => ({
          id: item.id,
          url: item.url,
          imageCount: item.image_count,
          status: item.status,
          durationMs: item.duration_ms,
          score: item.score,
          productName: item.product_name,
          report: item.report,
          site: item.site,
          errorKind: item.error_kind,
          errorMessage: item.error_message,
          errorCause: item.error_cause,
          errorDetail: item.error_detail,
          createdAt: item.created_at,
        })),
      };
    }

    const search = data.search.toLocaleLowerCase("fr-FR");
    const [total] = await sql<{ total: number }>`
      select count(*)::int as total
      from (
        select id, 'contact'::text as source, name, email, message,
          sales_status, sales_note, read_at,
          null::text as designer_id, created_at
        from contact_requests
        union all
        select id, 'designer'::text as source, null::text as name, email, message,
          sales_status, sales_note, read_at,
          designer_id, created_at
        from designer_contact_requests
      ) as messages
      where (${data.messageSource}::text = 'all' or source = ${data.messageSource}::text)
        and (${data.salesStatus}::text = 'all' or sales_status = ${data.salesStatus}::text)
        and (
          ${search}::text = ''
          or position(${search} in lower(coalesce(name, ''))) > 0
          or position(${search} in lower(coalesce(email, ''))) > 0
          or position(${search} in lower(coalesce(message, ''))) > 0
          or position(${search} in lower(coalesce(designer_id, ''))) > 0
        )
    `;
    const items = await sql<{
      id: string;
      source: AdminMessageItem["source"];
      name: string | null;
      email: string | null;
      message: string;
      designer_id: string | null;
      created_at: string;
      sales_status: AdminSalesStatus;
      sales_note: string;
      read_at: string | null;
    }>`
      select id, source, name, email, message, designer_id, sales_status, sales_note, read_at::text, created_at::text
      from (
        select id, 'contact'::text as source, name, email, message,
          sales_status, sales_note, read_at,
          null::text as designer_id, created_at
        from contact_requests
        union all
        select id, 'designer'::text as source, null::text as name, email, message,
          sales_status, sales_note, read_at,
          designer_id, created_at
        from designer_contact_requests
      ) as messages
      where (${data.messageSource}::text = 'all' or source = ${data.messageSource}::text)
        and (${data.salesStatus}::text = 'all' or sales_status = ${data.salesStatus}::text)
        and (
          ${search}::text = ''
          or position(${search} in lower(coalesce(name, ''))) > 0
          or position(${search} in lower(coalesce(email, ''))) > 0
          or position(${search} in lower(coalesce(message, ''))) > 0
          or position(${search} in lower(coalesce(designer_id, ''))) > 0
        )
      order by created_at desc, id desc
      limit ${PAGE_SIZE} offset ${data.offset}
    `;
    return {
      counts: {
        audits: counts?.audits ?? 0,
        successfulAudits: counts?.successful_audits ?? 0,
        pendingAudits: counts?.pending_audits ?? 0,
        failedAudits: counts?.failed_audits ?? 0,
        messages: counts?.messages ?? 0,
        unreadMessages: counts?.unread_messages ?? 0,
      },
      kpiResetAt: await getKpiResetAt(sql.query),
      section: data.section,
      offset: data.offset,
      pageSize: PAGE_SIZE,
      totalItems: total?.total ?? 0,
      items: items.map((item) => ({
        id: item.id,
        source: item.source,
        name: item.name,
        email: item.email,
        message: item.message,
        designerId: item.designer_id,
        salesStatus: item.sales_status,
        salesNote: item.sales_note,
        read: item.read_at !== null,
        createdAt: item.created_at,
      })),
    };
  });
