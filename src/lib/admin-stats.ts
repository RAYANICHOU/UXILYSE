/**
 * Administration : suppression des statistiques, des contacts de rapport et des messages.
 * Chaque action exige une session admin et ne touche que ce qu'elle annonce.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "@/lib/db";
import { requireAdminSession } from "@/lib/admin";
import { setKpiResetAt } from "@/lib/admin-workspace-settings";

const ClearStatsSchema = z.object({
  scope: z.enum(["funnel", "leads", "all"]),
});

/**
 * Efface les statistiques choisies :
 * - funnel : événements de l'entonnoir (visiteurs, clics, étapes) ;
 * - leads : contacts ayant reçu leur rapport par e-mail ;
 * - all : les deux, et remet à zéro les compteurs d'audits (les audits sont conservés).
 */
export const clearAdminStats = createServerFn({ method: "POST" })
  .validator((input: unknown) => ClearStatsSchema.parse(input))
  .handler(async ({ data }) => {
    await requireAdminSession();
    const sql = await getSql();
    let events = 0;
    let leads = 0;
    if (data.scope === "funnel" || data.scope === "all") {
      events = (await sql<{ id: string }>`delete from funnel_events returning id::text`).length;
    }
    if (data.scope === "leads" || data.scope === "all") {
      leads = (await sql<{ id: string }>`delete from report_leads returning id`).length;
    }
    let kpiResetAt: string | null = null;
    if (data.scope === "all") kpiResetAt = await setKpiResetAt(sql.query, true);
    return { events, leads, kpiResetAt };
  });

export const deleteAdminLead = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ id: z.string().min(1).max(120) }).parse(input))
  .handler(async ({ data }) => {
    await requireAdminSession();
    const sql = await getSql();
    const deleted = await sql<{ id: string }>`
      delete from report_leads where id = ${data.id} returning id
    `;
    return { deleted: deleted.length };
  });

/** Supprime un message (contact ou designer) avec les réponses qui lui sont rattachées. */
export const deleteAdminMessage = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        id: z.string().min(1).max(120),
        source: z.enum(["contact", "designer"]),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    await requireAdminSession();
    const sql = await getSql();
    await sql`delete from message_replies where source = ${data.source} and message_id = ${data.id}`;
    const deleted =
      data.source === "contact"
        ? await sql<{ id: string }>`delete from contact_requests where id = ${data.id} returning id`
        : await sql<{ id: string }>`
            delete from designer_contact_requests where id = ${data.id} returning id
          `;
    const [counts] = await sql<{ unread: number }>`
      select (
        (select count(*) from contact_requests where read_at is null) +
        (select count(*) from designer_contact_requests where read_at is null)
      )::int as unread
    `;
    return { deleted: deleted.length, unreadMessages: counts?.unread ?? 0 };
  });
