import assert from "node:assert/strict";
import test from "node:test";
import { EVENT_NAMES, FUNNEL_STEPS } from "./analytics-events.ts";
import { buildReportEmail } from "./report-email-text.ts";

const report = {
  productName: "Exemple",
  score: 52,
  verdict: "Un site clair mais incomplet.",
  summary: "Résumé de l'audit.",
  findings: [
    { title: "Contraste faible", severity: "critical", recommendation: "Foncer le texte." },
    { title: "Bravo", severity: "praise", recommendation: "Continuer." },
    { title: "Libellés vagues", severity: "major", recommendation: "Préciser les boutons." },
  ],
} as never;

test("l'e-mail contient le score, les priorités et le lien", () => {
  const text = buildReportEmail(report, "https://uxilyse.com/r/abc");
  assert.match(text, /score 52\/100/);
  assert.match(text, /1\. Contraste faible/);
  assert.match(text, /2\. Libellés vagues/);
  assert.match(text, /https:\/\/uxilyse\.com\/r\/abc/);
});

test("les éloges ne sont pas listés comme priorités", () => {
  assert.doesNotMatch(buildReportEmail(report, "https://x.fr/r/a"), /Bravo/);
});

test("chaque étape de l'entonnoir est un événement connu", () => {
  for (const step of FUNNEL_STEPS) assert.ok(EVENT_NAMES.includes(step.name), step.name);
});
