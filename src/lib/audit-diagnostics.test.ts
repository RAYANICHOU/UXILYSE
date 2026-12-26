import assert from "node:assert/strict";
import test from "node:test";
import {
  AuditEngineError,
  CAUSES,
  causeForOpenRouterStatus,
  diagnoseAuditError,
  resolveCause,
} from "./audit-diagnostics.ts";

test("each OpenRouter status maps to its own cause", () => {
  assert.equal(causeForOpenRouterStatus(401), "openrouter_key");
  assert.equal(causeForOpenRouterStatus(402), "openrouter_credits");
  assert.equal(causeForOpenRouterStatus(403), "openrouter_access");
  assert.equal(causeForOpenRouterStatus(404), "openrouter_model_missing");
  assert.equal(causeForOpenRouterStatus(429), "openrouter_rate_limit");
  assert.equal(causeForOpenRouterStatus(503), "openrouter_overloaded");
  assert.equal(causeForOpenRouterStatus(418), "openrouter_error");
});

test("an engine error keeps its cause, status and detail", () => {
  const diagnosis = diagnoseAuditError(
    new AuditEngineError("openrouter_credits", "Crédits requis", {
      status: 402,
      detail: "Insufficient credits",
    }),
  );
  assert.equal(diagnosis.cause, "openrouter_credits");
  assert.equal(diagnosis.detail, "HTTP 402 · Insufficient credits");
});

test("timeouts and network failures are recognised", () => {
  const timeout = new Error("The operation timed out");
  timeout.name = "TimeoutError";
  assert.equal(diagnoseAuditError(timeout).cause, "openrouter_timeout");
  assert.equal(diagnoseAuditError(new TypeError("fetch failed")).cause, "openrouter_network");
});

test("an unexpected error becomes a server error with its message", () => {
  const diagnosis = diagnoseAuditError(new Error("boom"));
  assert.equal(diagnosis.cause, "server_error");
  assert.equal(diagnosis.detail, "boom");
});

test("the detail is capped", () => {
  assert.ok(diagnoseAuditError(new Error("x".repeat(5000))).detail.length <= 600);
});

test("old rows without a cause are still explained", () => {
  assert.equal(resolveCause(null, "timeout"), "function_timeout");
  assert.equal(resolveCause(null, "unavailable"), "unknown");
  assert.equal(resolveCause("openrouter_key", "unavailable"), "openrouter_key");
  assert.equal(resolveCause("not_a_cause", null), "unknown");
});

test("every cause has a label, a place and at least one check", () => {
  for (const info of Object.values(CAUSES)) {
    assert.ok(info.label && info.where && info.checks.length > 0);
  }
});
