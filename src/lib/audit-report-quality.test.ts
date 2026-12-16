import assert from "node:assert/strict";
import { test } from "node:test";
import type { AuditFinding } from "./audit-types.ts";
import { orderFindingsBySeverity, reconcileVerdict } from "./audit-report-quality.ts";

function finding(title: string, severity: AuditFinding["severity"]): AuditFinding {
  return {
    title,
    severity,
    confidence: "high",
    evidence: [
      {
        source: "page_text",
        reference: "https://example.com/",
        excerpt: "Une preuve suffisamment précise",
      },
    ],
    category: "Guidage utilisateur",
    problem: "Problème observé",
    observation: "Observation directe",
    why: "Cela gêne le parcours",
    impact: "Une tâche devient plus difficile",
    recommendation: "Clarifier le libellé de l’action",
    improvement: "Clarifier le libellé de l’action",
  };
}

test("orders findings by the defined severity hierarchy and preserves ties", () => {
  const input = [
    finding("Confort", "minor"),
    finding("Blocage", "critical"),
    finding("Ralentissement", "major"),
    finding("Autre blocage", "critical"),
  ];

  assert.deepEqual(
    orderFindingsBySeverity(input).map(({ title }) => title),
    ["Blocage", "Autre blocage", "Ralentissement", "Confort"],
  );
});

test("replaces a verdict that fails to lead with the most severe finding", () => {
  const findings = [finding("Problème mineur", "minor"), finding("Paiement bloqué", "critical")];

  assert.equal(
    reconcileVerdict("Le site reste globalement clair.", findings),
    "Priorité critique : Paiement bloqué.",
  );
  assert.equal(
    reconcileVerdict(
      "Priorité critique : Paiement bloqué. Le CTA est difficile à trouver.",
      findings,
    ),
    "Priorité critique : Paiement bloqué.",
  );
});

test("uses a neutral verdict when no evidence-backed findings remain", () => {
  assert.equal(
    reconcileVerdict("Un problème grave bloque le site.", []),
    "Aucun constat étayé n’a été retenu.",
  );
});
