import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ADMIN_PASSWORD_MIN_LENGTH,
  ADMIN_SESSION_SECRET_MIN_LENGTH,
  isAdminConfigValid,
} from "./admin-config.ts";

test("admin access requires long password and session secret values", () => {
  assert.equal(isAdminConfigValid(), false);
  assert.equal(isAdminConfigValid("p".repeat(ADMIN_PASSWORD_MIN_LENGTH), "s"), false);
  assert.equal(isAdminConfigValid("p", "s".repeat(ADMIN_SESSION_SECRET_MIN_LENGTH)), false);
  assert.equal(
    isAdminConfigValid(
      "p".repeat(ADMIN_PASSWORD_MIN_LENGTH - 1),
      "s".repeat(ADMIN_SESSION_SECRET_MIN_LENGTH),
    ),
    false,
  );
  assert.equal(
    isAdminConfigValid(
      "p".repeat(ADMIN_PASSWORD_MIN_LENGTH),
      "s".repeat(ADMIN_SESSION_SECRET_MIN_LENGTH - 1),
    ),
    false,
  );
  assert.equal(
    isAdminConfigValid(
      "p".repeat(ADMIN_PASSWORD_MIN_LENGTH),
      "s".repeat(ADMIN_SESSION_SECRET_MIN_LENGTH),
    ),
    true,
  );
});
