import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  getContactFormEnabled,
  setContactFormEnabled,
  type AdminWorkspaceSettingsQuery,
} from "./admin-workspace-settings.ts";

async function createSettingsDatabase() {
  const db = new PGlite();
  await db.waitReady;
  await db.exec(`
    create table admin_workspace_settings (
      id text primary key,
      contact_form_enabled boolean not null default true,
      updated_at timestamptz not null default current_timestamp
    );
    insert into admin_workspace_settings (id, contact_form_enabled)
    values ('default', true);
  `);
  const query: AdminWorkspaceSettingsQuery = async <T = Record<string, unknown>>(
    text: string,
    params: unknown[] = [],
  ) => {
    const result = await db.query<T>(text, params);
    return result.rows;
  };
  return { db, query };
}

test("reads and updates contact availability without replacing other workspace settings", async () => {
  const { db, query } = await createSettingsDatabase();
  try {
    assert.equal(await getContactFormEnabled(query), true);
    assert.equal(await setContactFormEnabled(query, false), false);
    assert.equal(await getContactFormEnabled(query), false);
    assert.equal(await setContactFormEnabled(query, true), true);
    assert.equal(await getContactFormEnabled(query), true);
  } finally {
    await db.close();
  }
});

test("fails closed when the workspace setting is missing", async () => {
  const { db, query } = await createSettingsDatabase();
  try {
    await db.exec("delete from admin_workspace_settings where id = 'default'");
    assert.equal(await getContactFormEnabled(query), false);
  } finally {
    await db.close();
  }
});
