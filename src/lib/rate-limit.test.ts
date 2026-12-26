import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  clientFingerprint,
  hitRateLimit,
  refundRateLimit,
  type RateLimitQuery,
} from "./rate-limit.ts";

async function setup() {
  const db = new PGlite();
  await db.exec(`create table rate_limits (
    scope text not null, client text not null, window_start timestamptz not null,
    hits integer not null default 1, primary key (scope, client, window_start))`);
  const query: RateLimitQuery = async (text, params) =>
    (await db.query(text, params)).rows as never;
  return query;
}

const rule = { scope: "t", limit: 3, windowSeconds: 3600 } as never;

test("the limit trips after the allowed number of hits", async () => {
  const query = await setup();
  for (let i = 1; i <= 3; i += 1) {
    assert.equal((await hitRateLimit(query, rule, "a")).limited, false);
  }
  assert.equal((await hitRateLimit(query, rule, "a")).limited, true);
});

test("clients are counted separately", async () => {
  const query = await setup();
  for (let i = 0; i < 5; i += 1) await hitRateLimit(query, rule, "a");
  assert.equal((await hitRateLimit(query, rule, "b")).limited, false);
});

test("a database failure never blocks the request", async () => {
  const broken: RateLimitQuery = async () => {
    throw new Error("db down");
  };
  assert.equal((await hitRateLimit(broken, rule, "a")).limited, false);
});

test("the fingerprint hides the IP and prefers x-real-ip", () => {
  const headers = new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2", "x-real-ip": "3.3.3.3" });
  const print = clientFingerprint(headers, "salt");
  assert.match(print, /^[0-9a-f]{32}$/);
  assert.ok(!print.includes("3.3.3.3"));
  assert.equal(print, clientFingerprint(new Headers({ "x-real-ip": "3.3.3.3" }), "salt"));
  assert.notEqual(print, clientFingerprint(new Headers({ "x-real-ip": "4.4.4.4" }), "salt"));
});

test("a refunded hit frees one slot of the quota", async () => {
  const query = await setup();
  for (let i = 0; i < 3; i += 1) await hitRateLimit(query, rule, "a");
  await refundRateLimit(query, rule, "a");
  assert.equal((await hitRateLimit(query, rule, "a")).limited, false);
  assert.equal((await hitRateLimit(query, rule, "a")).limited, true);
});
