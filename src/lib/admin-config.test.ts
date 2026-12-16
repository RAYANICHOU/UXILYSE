import assert from "node:assert/strict";
import { test } from "node:test";
import { isAdminConfigValid } from "./admin-config.ts";

test("admin access requires non-empty password and session secret values", () => {
  assert.equal(isAdminConfigValid(), false);
  assert.equal(isAdminConfigValid("", "secret"), false);
  assert.equal(isAdminConfigValid("password", ""), false);
  assert.equal(isAdminConfigValid("   ", "secret"), false);
  assert.equal(isAdminConfigValid("password", "   "), false);
  assert.equal(isAdminConfigValid("p", "s"), true);
});
