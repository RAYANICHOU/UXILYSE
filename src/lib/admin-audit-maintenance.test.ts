import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  AUDIT_RETENTION_DAYS,
  deleteAuditsByIds,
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

test("deletes only the selected audit IDs", async () => {
  const { db, query } = await createAuditDatabase();
  try {
    await db.exec(`
      insert into audit_requests (id, created_at) values
        ('first', current_timestamp),
        ('second', current_timestamp),
        ('keep', current_timestamp)
    `);

    const deleted = await deleteAuditsByIds(query, ["first", "second", "missing", "first"]);
    const remaining = await query<{ id: string }>("select id from audit_requests order by id");

    assert.deepEqual(deleted.map((row) => row.id).sort(), ["first", "second"]);
    assert.deepEqual(
      remaining.map((row) => row.id),
      ["keep"],
    );
    await assert.rejects(deleteAuditsByIds(query, []), /Sélectionnez au moins un audit/);
  } finally {
    await db.close();
  }
});

test("audit dashboard query handles status, search, and pagination", async () => {
  const { db, query } = await createAuditDatabase();
  try {
    await db.exec(`
      insert into audit_requests (id, created_at, status, product_name, url) values
        ('successful', '2024-01-01T12:00:00Z', 'succeeded', 'Inside', 'https://inside.example'),
        ('failed', '2024-01-01T13:00:00Z', 'failed', 'Outside', 'https://outside.example')
    `);
    const dashboardQuery = `select id from audit_requests
      where ($1::text = 'all' or status = $2::text)
        and (
          $3::text = ''
          or position($4 in lower(coalesce(product_name, ''))) > 0
          or position($5 in lower(coalesce(url, ''))) > 0
          or position($6 in lower(coalesce(error_kind, ''))) > 0
          or position($7 in lower(coalesce(id, ''))) > 0
        )
      order by created_at desc, id desc
      limit $8 offset $9`;
    const filtered = await query<{ id: string }>(dashboardQuery, [
      "failed",
      "failed",
      "outside",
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
      50,
      0,
    ]);

    assert.deepEqual(
      filtered.map((row) => row.id),
      ["failed"],
    );
    assert.deepEqual(
      unfiltered.map((row) => row.id),
      ["failed", "successful"],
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
