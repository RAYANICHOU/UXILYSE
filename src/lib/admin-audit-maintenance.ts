export const AUDIT_RETENTION_DAYS = 30;

const CLEANUP_BATCH_SIZE = 500;
const MAX_CLEANUP_BATCHES_PER_RUN = 20;

export type AdminAuditQuery = <T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
) => Promise<T[]>;

export async function deleteAuditsByIds(query: AdminAuditQuery, ids: string[]) {
  if (ids.length === 0 || ids.some((id) => !id.trim())) {
    throw new Error("Sélectionnez au moins un audit à supprimer.");
  }

  return query<{ id: string }>(
    "delete from audit_requests where id = any($1::text[]) returning id",
    [[...new Set(ids)]],
  );
}

/** Durée au-delà de laquelle un audit « en cours » est considéré comme interrompu. */
export const STALE_PENDING_MINUTES = 10;

/** Marque comme échoués les audits restés « en cours » (fonction coupée avant la fin). */
export async function failStalePendingAudits(query: AdminAuditQuery) {
  const rows = await query<{ id: string }>(
    `update audit_requests
     set status = 'failed',
       error_kind = 'timeout',
       error_message = 'Analyse interrompue avant la fin (délai dépassé).'
     where status = 'pending'
       and created_at < current_timestamp - ($1::int * interval '1 minute')
     returning id`,
    [STALE_PENDING_MINUTES],
  );
  return rows.length;
}

export async function pruneExpiredAudits(query: AdminAuditQuery) {
  let deletedCount = 0;

  for (let batch = 0; batch < MAX_CLEANUP_BATCHES_PER_RUN; batch += 1) {
    const [result] = await query<{ deleted_count: number }>(
      `with deleted as (
        delete from audit_requests
        where id in (
          select id
          from audit_requests
          where created_at < current_timestamp - ($1::int * interval '1 day')
          order by created_at asc, id asc
          limit $2::int
        )
        returning 1
      )
      select count(*)::int as deleted_count from deleted`,
      [AUDIT_RETENTION_DAYS, CLEANUP_BATCH_SIZE],
    );
    const batchDeleted = result?.deleted_count ?? 0;
    deletedCount += batchDeleted;

    if (batchDeleted < CLEANUP_BATCH_SIZE) {
      return { deletedCount, hasMoreExpired: false };
    }
  }

  const [remaining] = await query<{ has_expired: boolean }>(
    `select exists (
      select 1
      from audit_requests
      where created_at < current_timestamp - ($1::int * interval '1 day')
    ) as has_expired`,
    [AUDIT_RETENTION_DAYS],
  );
  return { deletedCount, hasMoreExpired: remaining?.has_expired ?? false };
}
