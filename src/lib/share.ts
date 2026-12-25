/**
 * Liens de partage publics d'un rapport (/r/<jeton>).
 * Le rapport est copié au moment du partage : il reste lisible après la purge des audits à 30 jours,
 * jusqu'à ce que son auteur désactive le lien.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { AuditRecord, AuditReport, SiteAudit } from "@/lib/audit-types";
import { getSql } from "@/lib/db";

const AuditIdSchema = z.object({ auditId: z.string().trim().min(1).max(120) });
const TokenSchema = z.object({ token: z.string().trim().min(10).max(80) });

async function guard() {
  const { assertSameSiteRequest } = await import("./auth/isolation.server");
  assertSameSiteRequest();
  const { setResponseHeader } = await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control", "private, no-store");
}

/** Retourne le jeton de partage d'un audit (le crée ou le réactive au besoin). Serveur uniquement. */
export async function ensureShareToken(auditId: string) {
  const sql = await getSql();
  const [existing] = await sql<{ token: string }>`
    select token from shared_reports where audit_id = ${auditId}
  `;
  if (existing) {
    await sql`update shared_reports set revoked_at = null where token = ${existing.token}`;
    return existing.token;
  }

  // Source : l'historique du compte (conservé) ou l'audit récent (30 jours).
  const [source] = await sql<{
    url: string | null;
    image_count: number;
    report: AuditReport;
    site: SiteAudit | null;
  }>`
    select url, image_count, report, site from audit_requests
    where id = ${auditId} and status = 'succeeded' and report is not null
    union all
    select url, image_count, report, site from user_audits where id = ${auditId}
    limit 1
  `;
  if (!source) throw new Error("Cet audit n'est plus disponible pour le partage.");

  const { randomBytes } = await import("node:crypto");
  const { getSessionUser } = await import("./account-session.server");
  const user = await getSessionUser();
  const token = randomBytes(18).toString("base64url");
  await sql`
    insert into shared_reports (token, audit_id, user_id, url, image_count, report, site)
    values (
      ${token}, ${auditId}, ${user?.id ?? null}, ${source.url}, ${source.image_count},
      ${JSON.stringify(source.report)}::jsonb,
      ${source.site ? JSON.stringify(source.site) : null}::jsonb
    )
    on conflict (audit_id) do nothing
  `;
  const [saved] = await sql<{ token: string }>`
    select token from shared_reports where audit_id = ${auditId}
  `;
  return saved?.token ?? token;
}

export const createShareLink = createServerFn({ method: "POST" })
  .validator((input: unknown) => AuditIdSchema.parse(input))
  .handler(async ({ data }) => {
    await guard();
    const sql = await getSql();
    const { isRateLimited, SHARE_RULES } = await import("./rate-limit.server");
    if (await isRateLimited(sql.query, SHARE_RULES)) {
      throw new Error("Trop de liens créés. Réessayez dans une heure.");
    }
    return { token: await ensureShareToken(data.auditId) };
  });

export const revokeShareLink = createServerFn({ method: "POST" })
  .validator((input: unknown) => AuditIdSchema.parse(input))
  .handler(async ({ data }) => {
    await guard();
    const sql = await getSql();
    await sql`update shared_reports set revoked_at = now() where audit_id = ${data.auditId}`;
    return { revoked: true };
  });

export const getSharedReport = createServerFn({ method: "GET" })
  .validator((input: unknown) => TokenSchema.parse(input))
  .handler(async ({ data }): Promise<AuditRecord | null> => {
    await guard();
    const sql = await getSql();
    const [row] = await sql<{
      url: string | null;
      image_count: number;
      report: AuditReport;
      site: SiteAudit | null;
      created_at: string;
    }>`
      select url, image_count, report, site, created_at::text
      from shared_reports where token = ${data.token} and revoked_at is null
    `;
    if (!row) return null;
    return {
      id: `shared-${data.token}`,
      createdAt: new Date(row.created_at).getTime(),
      url: row.url ?? undefined,
      imageCount: row.image_count,
      report: row.report,
      site: row.site ?? undefined,
    };
  });
