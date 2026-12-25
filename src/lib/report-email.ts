/**
 * Envoi du rapport par e-mail sans compte (« Recevoir ce rapport »).
 * L'e-mail contient le score, les constats prioritaires et un lien de partage vers le rapport complet.
 * Le contact est enregistré dans report_leads, avec son consentement éventuel à être relancé.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { AuditReport } from "@/lib/audit-types";
import { buildReportEmail } from "@/lib/report-email-text";
import { getSql } from "@/lib/db";

const EmailReportSchema = z.object({
  auditId: z.string().trim().min(1).max(120),
  email: z.email().max(320),
  followUp: z.boolean(),
});

function siteOrigin() {
  const configured = process.env.SITE_URL?.trim().replace(/\/+$/, "");
  return configured || null;
}

export const emailReport = createServerFn({ method: "POST" })
  .validator((input: unknown) => EmailReportSchema.parse(input))
  .handler(async ({ data }) => {
    const { assertSameSiteRequest } = await import("./auth/isolation.server");
    assertSameSiteRequest();
    const { getRequest, setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");

    const sql = await getSql();
    const { isRateLimited, EMAIL_REPORT_RULES } = await import("./rate-limit.server");
    if (await isRateLimited(sql.query, EMAIL_REPORT_RULES)) {
      throw new Error("Trop d'envois. Réessayez dans une heure.");
    }

    const { ensureShareToken } = await import("./share");
    const token = await ensureShareToken(data.auditId);
    const [shared] = await sql<{ url: string | null; report: AuditReport }>`
      select url, report from shared_reports where token = ${token}
    `;
    if (!shared) throw new Error("Ce rapport n'est plus disponible.");

    const origin = siteOrigin() ?? new URL(getRequest().url).origin;
    const link = `${origin}/r/${token}`;
    const email = data.email.trim().toLowerCase();

    const { sendMail } = await import("./mailer.server");
    const result = await sendMail({
      to: email,
      subject: `Votre audit Uxilyse : ${shared.report.productName} (${shared.report.score}/100)`,
      text: buildReportEmail(shared.report, link),
      replyTo: process.env.MAIL_REPLY_TO?.trim() || undefined,
    });

    await sql`
      insert into report_leads (id, email, audit_id, url, score, follow_up, status)
      values (
        ${crypto.randomUUID()}, ${email}, ${data.auditId}, ${shared.url},
        ${shared.report.score}, ${data.followUp}, ${result.status}
      )
    `;
    return { status: result.status, link };
  });
