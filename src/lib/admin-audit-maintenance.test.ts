import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  AUDIT_DATE_TIME_ZONE,
  AUDIT_RETENTION_DAYS,
  deleteAuditsInDateRange,
  isValidAuditDate,
  isValidAuditDateRange,
  pruneExpiredAudits,
  type AdminAuditQuery,
} from "./admin-audit-maintenance.ts";

async function createAuditDatabase() {
  const db = new PGlite();
  await db.waitReady;
  await db.exec(`
    create table audit_requests (
      id text primary key,
      created_at timestamptz not null,
      status text not null default 'succeeded',
      product_name text,
      url text,
      error_kind text
    )
  `);
  const query: AdminAuditQuery = async <T = Record<string, unknown>>(
    text: string,
    params: unknown[] = [],
  ) => {
    const result = await db.query<T>(text, params);
    return result.rows;
  };
  return { db, query };
}

test("validates calendar dates and inclusive date ranges", () => {
  assert.equal(isValidAuditDate("2024-02-29"), true);
  assert.equal(isValidAuditDate("2023-02-29"), false);
  assert.equal(isValidAuditDate("2024-2-01"), false);
  assert.equal(isValidAuditDateRange("2024-01-01", "2024-01-01"), true);
  assert.equal(isValidAuditDateRange("2024-01-02", "2024-01-01"), false);
});

test("deletes every audit within an inclusive calendar-day range", async () => {
  const { db, query } = await createAuditDatabase();
  try {
    await db.exec(`
      insert into audit_requests (id, created_at) values
        ('before', '2023-12-31T22:59:59Z'),
        ('start', '2023-12-31T23:00:00Z'),
        ('end', '2024-01-01T22:59:59Z'),
        ('after', '2024-01-01T23:00:00Z')
    `);

    const deleted = await deleteAuditsInDateRange(query, "2024-01-01", "2024-01-01");
    const remaining = await query<{ id: string }>("select id from audit_requests order by id");

    assert.equal(deleted, 2);
    assert.deepEqual(
      remaining.map((row) => row.id),
      ["after", "before"],
    );
    await assert.rejects(deleteAuditsInDateRange(query, "2024-01-02", "2024-01-01"));
  } finally {
    await db.close();
  }
});

test("audit dashboard query handles dates, search, and pagination without ambiguous params", async () => {
  const { db, query } = await createAuditDatabase();
  try {
    await db.exec(`
      insert into audit_requests (id, created_at, product_name, url) values
        ('before', '2023-12-31T22:59:59Z', 'Before', 'https://before.example'),
        ('inside', '2024-01-01T12:00:00Z', 'Inside', 'https://inside.example'),
        ('after', '2024-01-01T23:00:00Z', 'After', 'https://after.example')
    `);
    const dashboardQuery = `select id from audit_requests
      where ($1::text = 'all' or status = $2::text)
        and ($3::text = '' or created_at >= (
          nullif($4::text, '')::date::timestamp at time zone '${AUDIT_DATE_TIME_ZONE}'
        ))
        and ($5::text = '' or created_at < (
          (nullif($6::text, '')::date + interval '1 day')
          at time zone '${AUDIT_DATE_TIME_ZONE}'
        ))
        and (
          $7::text = ''
          or position($8 in lower(coalesce(product_name, ''))) > 0
          or position($9 in lower(coalesce(url, ''))) > 0
          or position($10 in lower(coalesce(error_kind, ''))) > 0
          or position($11 in lower(coalesce(id, ''))) > 0
        )
      order by created_at desc, id desc
      limit $12 offset $13`;
    const filtered = await query<{ id: string }>(dashboardQuery, [
      "all",
      "all",
      "2024-01-01",
      "2024-01-01",
      "2024-01-01",
      "2024-01-01",
      "",
      "",
      "",
      "",
      "",
      50,
      0,
    ]);
    const unfiltered = await query<{ id: string }>(dashboardQuery, [
      "all",
      "all",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      50,
      0,
    ]);

    assert.deepEqual(
      filtered.map((row) => row.id),
      ["inside"],
    );
    assert.deepEqual(
      unfiltered.map((row) => row.id),
      ["after", "inside", "before"],
    );
  } finally {
    await db.close();
  }
});

test("admin sales migration clears existing audits and initializes prospect tracking", async () => {
  const db = new PGlite();
  await db.waitReady;
  try {
    await db.exec(`
      create table audit_requests (id text primary key);
      create table contact_requests (id text primary key);
      create table designer_contact_requests (id text primary key);
      insert into audit_requests values ('old-audit');
      insert into contact_requests values ('contact');
      insert into designer_contact_requests values ('designer');
    `);
    const migration = await readFile(
      new URL("../../migrations/0009_admin_sales_pipeline.sql", import.meta.url),
      "utf8",
    );
    await db.exec(migration);

    const { rows: audits } = await db.query<{ count: number }>(
      "select count(*)::int as count from audit_requests",
    );
    const contacts = await db.query<{ sales_status: string; sales_note: string }>(
      "select sales_status, sales_note from contact_requests union all select sales_status, sales_note from designer_contact_requests",
    );

    assert.equal(audits[0].count, 0);
    assert.deepEqual(contacts.rows, [
      { sales_status: "new", sales_note: "" },
      { sales_status: "new", sales_note: "" },
    ]);
  } finally {
    await db.close();
  }
});

test(`prunes audits older than ${AUDIT_RETENTION_DAYS} days in bounded batches`, async () => {
  const { db, query } = await createAuditDatabase();
  try {
    await db.exec(`
      insert into audit_requests (id, created_at) values
        ('expired', current_timestamp - interval '31 days'),
        ('retained', current_timestamp - interval '29 days')
    `);

    const result = await pruneExpiredAudits(query);
    const remaining = await query<{ id: string }>("select id from audit_requests");

    assert.deepEqual(result, { deletedCount: 1, hasMoreExpired: false });
    assert.deepEqual(
      remaining.map((row) => row.id),
      ["retained"],
    );
  } finally {
    await db.close();
  }
});
