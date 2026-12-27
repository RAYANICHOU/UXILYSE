/**
 * Administration : comptes utilisateurs, dépenses OpenRouter et santé du moteur d'audit.
 * Lecture seule sauf la suppression d'un compte et le budget mensuel.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "@/lib/db";
import { requireAdminSession } from "@/lib/admin";

const ACCOUNTS_PAGE_SIZE = 25;

export type AdminAccountItem = {
  id: string;
  email: string;
  name: string;
  profession: string;
  provider: string | null;
  createdAt: string;
  auditCount: number;
  lastAuditAt: string | null;
};

export type AdminAccountsData = {
  total: number;
  signupsToday: number;
  signups7d: number;
  signups30d: number;
  withAudits: number;
  offset: number;
  pageSize: number;
  items: AdminAccountItem[];
};

export type AdminAccountAudit = {
  id: string;
  url: string | null;
  imageCount: number;
  productName: string | null;
  score: number | null;
  createdAt: string;
};

export type AdminSpendData = {
  /** Clé OpenRouter présente côté serveur. */
  configured: boolean;
  /** Lecture de la consommation réussie. */
  live: boolean;
  error: string | null;
  usage: { total: number; daily: number; weekly: number; monthly: number } | null;
  keyLimit: number | null;
  keyLimitRemaining: number | null;
  budgetUsd: number | null;
  audits: { day: number; week: number; month: number };
  health: {
    days: number;
    succeeded: number;
    failed: number;
    pending: number;
    avgSeconds: number | null;
    p90Seconds: number | null;
    failuresByKind: { kind: string; count: number }[];
  };
  signups30d: number;
};

const AccountsSchema = z.object({
  search: z.string().trim().max(120).default(""),
  offset: z.number().int().min(0).max(100_000).default(0),
});
const IdSchema = z.object({ id: z.string().trim().min(1).max(120) });
const BudgetSchema = z.object({ usd: z.number().min(0).max(100_000).nullable() });

export const getAdminAccounts = createServerFn({ method: "GET" })
  .validator((input: unknown) => AccountsSchema.parse(input))
  .handler(async ({ data }): Promise<AdminAccountsData> => {
    await requireAdminSession();
    const sql = await getSql();
    const search = data.search.toLocaleLowerCase("fr-FR");
    const [stats] = await sql<{
      total: number;
      today: number;
      week: number;
      month: number;
      with_audits: number;
    }>`
      select
        count(*)::int as total,
        count(*) filter (where created_at >= date_trunc('day', now()))::int as today,
        count(*) filter (where created_at >= now() - interval '7 days')::int as week,
        count(*) filter (where created_at >= now() - interval '30 days')::int as month,
        (select count(distinct user_id)::int from user_audits) as with_audits
      from app_users
    `;
    const [filtered] = await sql<{ total: number }>`
      select count(*)::int as total from app_users
      where ${search}::text = ''
        or position(${search} in lower(email)) > 0
        or position(${search} in lower(name)) > 0
        or position(${search} in lower(profession)) > 0
    `;
    const rows = await sql<{
      id: string;
      email: string;
      name: string;
      profession: string;
      provider: string | null;
      created_at: string;
      audit_count: number;
      last_audit_at: string | null;
    }>`
      select u.id, u.email, u.name, u.profession, u.provider, u.created_at::text,
        coalesce(a.audit_count, 0)::int as audit_count,
        a.last_audit_at::text as last_audit_at
      from app_users u
      left join (
        select user_id, count(*) as audit_count, max(created_at) as last_audit_at
        from user_audits group by user_id
      ) a on a.user_id = u.id
      where ${search}::text = ''
        or position(${search} in lower(u.email)) > 0
        or position(${search} in lower(u.name)) > 0
        or position(${search} in lower(u.profession)) > 0
      order by u.created_at desc
      limit ${ACCOUNTS_PAGE_SIZE} offset ${data.offset}
    `;
    return {
      total: filtered?.total ?? 0,
      signupsToday: stats?.today ?? 0,
      signups7d: stats?.week ?? 0,
      signups30d: stats?.month ?? 0,
      withAudits: stats?.with_audits ?? 0,
      offset: data.offset,
      pageSize: ACCOUNTS_PAGE_SIZE,
      items: rows.map((row) => ({
        id: row.id,
        email: row.email,
        name: row.name,
        profession: row.profession,
        provider: row.provider,
        createdAt: row.created_at,
        auditCount: row.audit_count,
        lastAuditAt: row.last_audit_at,
      })),
    };
  });

export const getAdminAccountAudits = createServerFn({ method: "GET" })
  .validator((input: unknown) => IdSchema.parse(input))
  .handler(async ({ data }): Promise<AdminAccountAudit[]> => {
    await requireAdminSession();
    const sql = await getSql();
    const rows = await sql<{
      id: string;
      url: string | null;
      image_count: number;
      product_name: string | null;
      score: number | null;
      created_at: string;
    }>`
      select id, url, image_count, product_name, score, created_at::text
      from user_audits where user_id = ${data.id}
      order by created_at desc limit 50
    `;
    return rows.map((row) => ({
      id: row.id,
      url: row.url,
      imageCount: row.image_count,
      productName: row.product_name,
      score: row.score,
      createdAt: row.created_at,
    }));
  });

/** Supprime le compte ; ses sessions et son historique partent avec (clés étrangères en cascade). */
export const deleteAdminAccount = createServerFn({ method: "POST" })
  .validator((input: unknown) => IdSchema.parse(input))
  .handler(async ({ data }) => {
    await requireAdminSession();
    const sql = await getSql();
    const rows = await sql<{ id: string; email: string }>`
      delete from app_users where id = ${data.id} returning id, email
    `;
    if (rows.length === 0) throw new Error("Ce compte n'existe plus.");
    // Un éventuel code de réinitialisation en attente pour cette adresse n'a plus d'objet.
    await sql`delete from login_codes where email = ${rows[0]!.email.trim().toLowerCase()}`;
    return { deletedId: data.id };
  });

/** Évite qu'un tableur interprète une cellule comme une formule. */
function csvCell(value: string | number | null) {
  let text = value === null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export const exportAdminAccountsCsv = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdminSession();
  const sql = await getSql();
  const rows = await sql<{
    email: string;
    name: string;
    profession: string;
    provider: string | null;
    created_at: string;
    audit_count: number;
  }>`
    select u.email, u.name, u.profession, u.provider, u.created_at::text,
      (select count(*)::int from user_audits a where a.user_id = u.id) as audit_count
    from app_users u order by u.created_at desc limit 20000
  `;
  const lines = [
    ["E-mail", "Nom", "Profession", "Connexion", "Inscription", "Audits"].map(csvCell).join(","),
    ...rows.map((row) =>
      [
        row.email,
        row.name,
        row.profession,
        row.provider ?? "e-mail",
        row.created_at.slice(0, 10),
        row.audit_count,
      ]
        .map(csvCell)
        .join(","),
    ),
  ];
  return { csv: `\uFEFF${lines.join("\n")}\n`, count: rows.length };
});

type OpenRouterKeyPayload = {
  data?: {
    usage?: number;
    usage_daily?: number;
    usage_weekly?: number;
    usage_monthly?: number;
    limit?: number | null;
    limit_remaining?: number | null;
  };
};

async function readOpenRouterUsage(): Promise<
  Pick<AdminSpendData, "live" | "error" | "usage" | "keyLimit" | "keyLimitRemaining">
> {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  const empty = { live: false, usage: null, keyLimit: null, keyLimitRemaining: null };
  if (!key) return { ...empty, error: "Clé OpenRouter non configurée." };
  try {
    const res = await fetch("https://openrouter.ai/api/v1/key", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return { ...empty, error: `OpenRouter a répondu ${res.status}.` };
    const body = (await res.json()) as OpenRouterKeyPayload;
    const d = body.data;
    if (!d) return { ...empty, error: "Réponse OpenRouter inattendue." };
    const num = (value: unknown) =>
      typeof value === "number" && Number.isFinite(value) ? value : 0;
    return {
      live: true,
      error: null,
      usage: {
        total: num(d.usage),
        daily: num(d.usage_daily),
        weekly: num(d.usage_weekly),
        monthly: num(d.usage_monthly),
      },
      keyLimit: typeof d.limit === "number" ? d.limit : null,
      keyLimitRemaining: typeof d.limit_remaining === "number" ? d.limit_remaining : null,
    };
  } catch {
    return { ...empty, error: "OpenRouter est injoignable pour le moment." };
  }
}

export const getAdminSpend = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminSpendData> => {
    await requireAdminSession();
    const sql = await getSql();
    const [live, budgetRows, audits, health, kinds, signups] = await Promise.all([
      readOpenRouterUsage(),
      sql<{ monthly_budget_usd: string | null }>`
        select monthly_budget_usd::text from admin_workspace_settings where id = 'default'
      `,
      sql<{ day: number; week: number; month: number }>`
        select
          count(*) filter (where created_at >= date_trunc('day', now()))::int as day,
          count(*) filter (where created_at >= now() - interval '7 days')::int as week,
          count(*) filter (where created_at >= date_trunc('month', now()))::int as month
        from audit_requests where status = 'succeeded' and created_at >= coalesce((select kpi_reset_at from admin_workspace_settings where id = 'default'), '-infinity'::timestamptz)
      `,
      sql<{
        succeeded: number;
        failed: number;
        pending: number;
        avg_ms: number | null;
        p90_ms: number | null;
      }>`
        select
          count(*) filter (where status = 'succeeded')::int as succeeded,
          count(*) filter (where status = 'failed')::int as failed,
          count(*) filter (where status = 'pending')::int as pending,
          avg(duration_ms) filter (where status = 'succeeded')::float as avg_ms,
          percentile_cont(0.9) within group (order by duration_ms)
            filter (where status = 'succeeded')::float as p90_ms
        from audit_requests
        where created_at >= greatest(now() - interval '30 days', coalesce((select kpi_reset_at from admin_workspace_settings where id = 'default'), '-infinity'::timestamptz))
      `,
      sql<{ kind: string; count: number }>`
        select coalesce(error_cause, error_kind, 'unknown') as kind, count(*)::int as count
        from audit_requests
        where status = 'failed'
          and created_at >= greatest(now() - interval '30 days', coalesce((select kpi_reset_at from admin_workspace_settings where id = 'default'), '-infinity'::timestamptz))
        group by 1 order by count desc limit 8
      `,
      sql<{ total: number }>`
        select count(*)::int as total from app_users where created_at >= now() - interval '30 days'
      `,
    ]);
    const budget = budgetRows[0]?.monthly_budget_usd;
    const h = health[0];
    const seconds = (ms: number | null | undefined) =>
      typeof ms === "number" ? Math.round(ms / 100) / 10 : null;
    return {
      configured: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
      ...live,
      budgetUsd: budget === null || budget === undefined ? null : Number(budget),
      audits: audits[0] ?? { day: 0, week: 0, month: 0 },
      health: {
        days: 30,
        succeeded: h?.succeeded ?? 0,
        failed: h?.failed ?? 0,
        pending: h?.pending ?? 0,
        avgSeconds: seconds(h?.avg_ms),
        p90Seconds: seconds(h?.p90_ms),
        failuresByKind: kinds,
      },
      signups30d: signups[0]?.total ?? 0,
    };
  },
);

export const setAdminBudget = createServerFn({ method: "POST" })
  .validator((input: unknown) => BudgetSchema.parse(input))
  .handler(async ({ data }) => {
    await requireAdminSession();
    const sql = await getSql();
    const [row] = await sql<{ monthly_budget_usd: string | null }>`
      insert into admin_workspace_settings (id, contact_form_enabled, monthly_budget_usd)
      values ('default', false, ${data.usd})
      on conflict (id) do update
        set monthly_budget_usd = excluded.monthly_budget_usd, updated_at = current_timestamp
      returning monthly_budget_usd::text
    `;
    return { budgetUsd: row?.monthly_budget_usd == null ? null : Number(row.monthly_budget_usd) };
  });
