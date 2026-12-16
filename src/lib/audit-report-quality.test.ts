import assert from "node:assert/strict";
import { test } from "node:test";
import type { AuditFinding } from "./audit-types.ts";
import {
  groupFindingsByTheme,
  mergeDuplicateFindings,
  orderFindingsBySeverity,
  prioritizeFindings,
  reconcileVerdict,
} from "./audit-report-quality.ts";

function finding(
  title: string,
  severity: AuditFinding["severity"],
  effort: AuditFinding["effort"] = "medium",
): AuditFinding {
  return {
    title,
    severity,
    confidence: "high",
    effort,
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

test("prioritizes impact divided by effort, using severity to break ties", () => {
  const findings = [
    finding("Critical effort élevé", "critical", "high"),
    finding("Important effort faible", "major", "low"),
    finding("Mineur effort faible", "minor", "low"),
  ];

  assert.deepEqual(
    prioritizeFindings(findings).map(({ title }) => title),
    ["Important effort faible", "Critical effort élevé", "Mineur effort faible"],
  );
});

test("merges same-theme duplicates while retaining the strongest evidence and severity", () => {
  const first = finding("Le bouton principal est discret", "major");
  first.location = "/ · bouton principal";
  first.confidence = "medium";
  const duplicate = finding("Le bouton principal est discret", "critical", "high");
  duplicate.location = "/offre · bouton d’inscription";
  duplicate.evidence = [
    {
      source: "page_text",
      reference: "https://example.com/offre",
      excerpt: "Créer votre espace maintenant",
    },
  ];
  duplicate.confidence = "high";

  const merged = mergeDuplicateFindings([first, duplicate]);

  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.severity, "critical");
  assert.equal(merged[0]?.confidence, "high");
  assert.equal(merged[0]?.evidence.length, 2);
  assert.equal(merged[0]?.location, "/offre · bouton d’inscription · / · bouton principal");
});

test("limits merged duplicate evidence to three items", () => {
  const first = finding("Le bouton principal est discret", "major");
  first.evidence = [1, 2, 3].map((index) => ({
    source: "page_text",
    reference: `https://example.com/${index}`,
    excerpt: `Une preuve suffisamment précise ${index}`,
  }));
  const duplicate = finding("Le bouton principal est discret", "critical");
  duplicate.evidence = [
    {
      source: "page_text",
      reference: "https://example.com/4",
      excerpt: "Une preuve suffisamment précise 4",
    },
  ];

  assert.equal(mergeDuplicateFindings([first, duplicate])[0]?.evidence.length, 3);
});

test("groups prioritized findings by theme without changing their order within each theme", () => {
  const pricing = finding("Carte tarifaire", "major", "medium");
  pricing.category = "Tarification";
  const action = finding("Action principale", "critical", "medium");
  action.category = "Guidage";
  const trust = finding("Texte de confiance", "minor", "low");
  trust.category = "Confiance";
  const prioritized = prioritizeFindings([pricing, action, trust]);
  const groups = groupFindingsByTheme(prioritized);

  assert.deepEqual(
    groups.map((group) => [group.category, group.findings.map(({ finding: item }) => item.title)]),
    [
      ["Guidage", ["Action principale"]],
      ["Tarification", ["Carte tarifaire"]],
      ["Confiance", ["Texte de confiance"]],
    ],
  );
});
