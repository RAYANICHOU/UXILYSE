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
    if (data.scope === "all") await sql`delete from feedback`;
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

export type AdminFeedbackData = {
  total: number;
  average: number | null;
  distribution: number[];
  recent: {
    id: string;
    kind: "report" | "global";
    rating: number;
    comment: string;
    url: string | null;
    author: string | null;
    createdAt: string;
  }[];
};

/** Avis reçus : moyenne, répartition des notes et derniers commentaires. */
export const getAdminFeedback = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminFeedbackData> => {
    await requireAdminSession();
    const sql = await getSql();
    const [stats] = await sql<{ total: number; average: number | null }>`
      select count(*)::int as total, avg(rating)::float as average
      from feedback where rating is not null
    `;
    const counts = await sql<{ rating: number; total: number }>`
      select rating, count(*)::int as total from feedback
      where rating is not null group by rating
    `;
    const recent = await sql<{
      id: string;
      kind: "report" | "global";
      rating: number;
      comment: string;
      url: string | null;
      author: string | null;
      created_at: string;
    }>`
      select f.id, f.kind, f.rating, f.comment, a.url, u.name as author, f.created_at::text
      from feedback f
      left join audit_requests a on a.id = f.audit_id
      left join app_users u on u.id = f.user_id
      where f.rating is not null
      order by f.created_at desc limit 30
    `;
    return {
      total: stats?.total ?? 0,
      average: stats?.average == null ? null : Math.round(stats.average * 10) / 10,
      distribution: [1, 2, 3, 4, 5].map(
        (rating) => counts.find((row) => row.rating === rating)?.total ?? 0,
      ),
      recent: recent.map((row) => ({
        id: row.id,
        kind: row.kind,
        rating: row.rating,
        comment: row.comment,
        url: row.url,
        author: row.author,
        createdAt: row.created_at,
      })),
    };
  },
);
