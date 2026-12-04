import assert from "node:assert/strict";
import { test } from "node:test";
import { isAdminConfigValid } from "./admin-config.ts";

test("admin access requires an explicit long password and session secret", () => {
  assert.equal(isAdminConfigValid(), false);
  assert.equal(isAdminConfigValid("long-enough-password"), false);
  assert.equal(isAdminConfigValid("short", "a".repeat(32)), false);
  assert.equal(isAdminConfigValid("a".repeat(16), "a".repeat(32)), true);
});
