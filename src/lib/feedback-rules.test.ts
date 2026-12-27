import assert from "node:assert/strict";
import test from "node:test";
import { shouldAskGlobalFeedback } from "./feedback-rules.ts";

test("la demande globale attend le troisième rapport", () => {
  assert.equal(shouldAskGlobalFeedback(2, { entries: [] }), false);
  assert.equal(shouldAskGlobalFeedback(3, { entries: [] }), true);
});

test("après une réponse, on attend dix rapports de plus", () => {
  const history = { entries: [{ dismissed: false, auditCount: 3 }] };
  assert.equal(shouldAskGlobalFeedback(12, history), false);
  assert.equal(shouldAskGlobalFeedback(13, history), true);
});

test("après un « plus tard », on attend trois rapports de plus", () => {
  const history = { entries: [{ dismissed: true, auditCount: 3 }] };
  assert.equal(shouldAskGlobalFeedback(5, history), false);
  assert.equal(shouldAskGlobalFeedback(6, history), true);
});

test("deux refus de suite arrêtent les demandes", () => {
  const history = {
    entries: [
      { dismissed: true, auditCount: 6 },
      { dismissed: true, auditCount: 3 },
    ],
  };
  assert.equal(shouldAskGlobalFeedback(50, history), false);
});

test("une réponse entre deux refus remet le compteur à zéro", () => {
  const history = {
    entries: [
      { dismissed: true, auditCount: 16 },
      { dismissed: false, auditCount: 13 },
      { dismissed: true, auditCount: 3 },
    ],
  };
  assert.equal(shouldAskGlobalFeedback(19, history), true);
});
