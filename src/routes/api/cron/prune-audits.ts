import { createFileRoute } from "@tanstack/react-router";
import {
  AUDIT_RETENTION_DAYS,
  failStalePendingAudits,
  pruneExpiredAudits,
} from "@/lib/admin-audit-maintenance";

export const Route = createFileRoute("/api/cron/prune-audits")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const configuredSecret = process.env.CRON_SECRET?.trim();
        if (!configuredSecret) {
          return Response.json({ error: "Cron secret is not configured." }, { status: 503 });
        }

        const authorization = request.headers.get("authorization") ?? "";
        const expected = Buffer.from(`Bearer ${configuredSecret}`);
        const actual = Buffer.from(authorization);
        const { timingSafeEqual } = await import("node:crypto");
        if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
          return Response.json({ error: "Unauthorized." }, { status: 401 });
        }

        try {
          const { getSql } = await import("@/lib/db");
          const sql = await getSql();
          const result = await pruneExpiredAudits(sql.query);
          const { pruneRateLimits } = await import("@/lib/rate-limit");
          await pruneRateLimits(sql.query);
          const { pruneFunnelEvents } = await import("@/lib/analytics");
          await pruneFunnelEvents(sql.query);
          const staleFailed = await failStalePendingAudits(sql.query);
          return Response.json({
            success: true,
            retentionDays: AUDIT_RETENTION_DAYS,
            staleFailed,
            ...result,
          });
        } catch (error) {
          console.error("[cron] Failed to prune expired admin audits", error);
          return Response.json({ error: "Audit cleanup failed." }, { status: 500 });
        }
      },
    },
  },
});
