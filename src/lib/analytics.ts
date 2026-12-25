/**
 * Mesure anonyme de l'entonnoir : un identifiant de session aléatoire, aucun cookie, aucune adresse IP.
 * Les événements sont conservés 90 jours. Ne jamais lever d'erreur côté client : la mesure ne doit rien bloquer.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { EVENT_NAMES } from "@/lib/analytics-events";
import { getSql } from "@/lib/db";
import type { RateLimitQuery } from "@/lib/rate-limit";

const TrackSchema = z.object({
  sessionId: z.string().min(8).max(64),
  name: z.enum(EVENT_NAMES),
  props: z
    .record(z.string().max(40), z.union([z.string().max(120), z.number(), z.boolean()]))
    .refine((value) => Object.keys(value).length <= 8)
    .optional(),
});

export const EVENT_RETENTION_DAYS = 90;

export const trackEvent = createServerFn({ method: "POST" })
  .validator((input: unknown) => TrackSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { assertSameSiteRequest } = await import("./auth/isolation.server");
      assertSameSiteRequest();
      const sql = await getSql();
      const { isRateLimited, TRACK_RULES } = await import("./rate-limit.server");
      if (await isRateLimited(sql.query, TRACK_RULES)) return { ok: false };
      await sql`
        insert into funnel_events (session_id, name, props)
        values (${data.sessionId}, ${data.name}, ${data.props ? JSON.stringify(data.props) : null}::jsonb)
      `;
      return { ok: true };
    } catch (error) {
      console.error("[analytics] event not recorded", error);
      return { ok: false };
    }
  });

export async function pruneFunnelEvents(query: RateLimitQuery) {
  await query(
    `delete from funnel_events where created_at < now() - interval '${EVENT_RETENTION_DAYS} days'`,
  );
}
