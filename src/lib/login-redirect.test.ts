import assert from "node:assert/strict";
import test from "node:test";
import { redirectedToLogin } from "./login-redirect.ts";

test("a redirect to a login page is detected", () => {
  assert.equal(
    redirectedToLogin(new URL("https://a.fr/app"), "https://a.fr/login?next=/app"),
    true,
  );
  assert.equal(redirectedToLogin(new URL("https://a.fr/"), "https://a.fr/connexion"), true);
});

test("a normal page or a requested login page is not flagged", () => {
  assert.equal(redirectedToLogin(new URL("https://a.fr/"), "https://a.fr/accueil"), false);
  assert.equal(redirectedToLogin(new URL("https://a.fr/login"), "https://a.fr/login"), false);
  assert.equal(redirectedToLogin(new URL("https://a.fr/"), "pas une url"), false);
});
