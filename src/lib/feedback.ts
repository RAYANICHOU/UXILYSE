/**
 * Avis des utilisateurs : note d'un rapport et satisfaction globale.
 * Les fonctions serveur sont appelées par src/components/lumen/feedback.tsx.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "@/lib/db";

const RatingSchema = z.number().int().min(1).max(5);
const SubmitSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("report"),
    auditId: z.string().trim().min(1).max(120),
    rating: RatingSchema,
    comment: z.string().trim().max(1_000).default(""),
  }),
  z.object({
    kind: z.literal("global"),
    dismissed: z.boolean().default(false),
    rating: RatingSchema.optional(),
    comment: z.string().trim().max(1_000).default(""),
  }),
]);

async function guard() {
  const { assertSameSiteRequest } = await import("./auth/isolation.server");
  assertSameSiteRequest();
  const { setResponseHeader } = await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control", "private, no-store");
}

async function sessionUser() {
  const { getSessionUser } = await import("./account-session.server");
  return getSessionUser();
}

async function auditCountOf(userId: string) {
  const sql = await getSql();
  const [row] = await sql<{ total: number }>`
    select count(*)::int as total from user_audits where user_id = ${userId}
  `;
  return row?.total ?? 0;
}

export const submitFeedback = createServerFn({ method: "POST" })
  .validator((input: unknown) => SubmitSchema.parse(input))
  .handler(async ({ data }) => {
    await guard();
    const sql = await getSql();
    const { isRateLimited, FEEDBACK_RULES } = await import("./rate-limit.server");
    if (await isRateLimited(sql.query, FEEDBACK_RULES)) {
      throw new Error("Trop d'envois. Réessayez plus tard.");
    }
    const user = await sessionUser();
    const id = crypto.randomUUID();
    if (data.kind === "report") {
      await sql`
        insert into feedback (id, kind, rating, comment, audit_id, user_id)
        values (${id}, 'report', ${data.rating}, ${data.comment}, ${data.auditId}, ${user?.id ?? null})
        on conflict (audit_id) where kind = 'report'
        do update set rating = excluded.rating, comment = excluded.comment
      `;
      return { ok: true };
    }
    if (!user) throw new Error("Connectez-vous pour donner votre avis.");
    if (!data.dismissed && !data.rating) throw new Error("Choisissez une note.");
    const count = await auditCountOf(user.id);
    await sql`
      insert into feedback (id, kind, rating, comment, user_id, audit_count, dismissed)
      values (
        ${id}, 'global', ${data.dismissed ? null : (data.rating ?? null)},
        ${data.dismissed ? "" : data.comment}, ${user.id}, ${count}, ${data.dismissed}
      )
    `;
    return { ok: true };
  });

/** Faut-il proposer le modal de satisfaction globale à la personne connectée ? */
export const getFeedbackPrompt = createServerFn({ method: "GET" }).handler(async () => {
  await guard();
  const user = await sessionUser();
  if (!user) return { global: false };
  try {
    const sql = await getSql();
    const rows = await sql<{ dismissed: boolean; audit_count: number | null }>`
      select dismissed, audit_count from feedback
      where kind = 'global' and user_id = ${user.id}
      order by created_at desc limit 20
    `;
    const { shouldAskGlobalFeedback } = await import("./feedback-rules");
    return {
      global: shouldAskGlobalFeedback(await auditCountOf(user.id), {
        entries: rows.map((row) => ({
          dismissed: row.dismissed,
          auditCount: row.audit_count ?? 0,
        })),
      }),
    };
  } catch {
    return { global: false };
  }
});
