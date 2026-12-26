import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  consumeResetCode,
  generateCode,
  issueResetCode,
  resetRecentlySent,
  RESET_MAX_ATTEMPTS,
  type CodeQuery,
} from "./reset-code.ts";

async function setup() {
  const db = new PGlite();
  await db.exec(`create table login_codes (
    email text primary key, code_hash text not null, attempts integer not null default 0,
    expires_at timestamptz not null, created_at timestamptz not null default now())`);
  const query: CodeQuery = async (text, params) => (await db.query(text, params)).rows as never;
  return { db, query };
}

const SECRET = "test-secret";

test("a code has six digits", () => {
  for (let i = 0; i < 50; i += 1) assert.match(generateCode(), /^\d{6}$/);
});

test("a valid code works once, whatever the case of the address", async () => {
  const { query } = await setup();
  const code = await issueResetCode(query, "Alex@Example.com", SECRET);
  assert.equal(await consumeResetCode(query, "alex@example.com", code, SECRET), true);
  assert.equal(await consumeResetCode(query, "alex@example.com", code, SECRET), false);
});

test("a wrong code fails, and too many failures lock the real one", async () => {
  const { query } = await setup();
  const code = await issueResetCode(query, "a@b.fr", SECRET);
  const wrong = code === "000000" ? "111111" : "000000";
  for (let i = 0; i < RESET_MAX_ATTEMPTS; i += 1) {
    assert.equal(await consumeResetCode(query, "a@b.fr", wrong, SECRET), false);
  }
  assert.equal(await consumeResetCode(query, "a@b.fr", code, SECRET), false);
});

test("an expired code is refused", async () => {
  const { db, query } = await setup();
  const code = await issueResetCode(query, "a@b.fr", SECRET);
  await db.exec("update login_codes set expires_at = now() - interval '1 minute'");
  assert.equal(await consumeResetCode(query, "a@b.fr", code, SECRET), false);
});

test("a new code replaces the previous one", async () => {
  const { query } = await setup();
  const first = await issueResetCode(query, "a@b.fr", SECRET);
  let second = await issueResetCode(query, "a@b.fr", SECRET);
  while (second === first) second = await issueResetCode(query, "a@b.fr", SECRET);
  assert.equal(await consumeResetCode(query, "a@b.fr", first, SECRET), false);
  assert.equal(await consumeResetCode(query, "a@b.fr", second, SECRET), true);
});

test("a code sent a moment ago blocks an immediate resend", async () => {
  const { query } = await setup();
  assert.equal(await resetRecentlySent(query, "a@b.fr"), false);
  await issueResetCode(query, "a@b.fr", SECRET);
  assert.equal(await resetRecentlySent(query, "A@B.fr"), true);
});

test("a code for another address does not work", async () => {
  const { query } = await setup();
  const code = await issueResetCode(query, "a@b.fr", SECRET);
  assert.equal(await consumeResetCode(query, "c@d.fr", code, SECRET), false);
});
