import assert from "node:assert/strict";
import test from "node:test";
import { isInvisibleTechnicalFinding } from "./technical-claims.ts";

const base = {
  title: "Contenu clair",
  problem: "Le bouton est peu visible.",
  observation: "Le bouton principal est gris clair.",
  location: "hero · bouton « Essayer »",
};

test("a technical claim seen only in the page text is dropped", () => {
  const finding = {
    ...base,
    title: "Code technique exposé dans le titre principal",
    evidence: [{ source: "page_text" as const }],
  };
  assert.equal(isInvisibleTechnicalFinding(finding), true);
});

test("a technical claim shown on a capture is kept", () => {
  const finding = {
    ...base,
    problem: "Du texte {{prenom}} s'affiche dans le titre.",
    evidence: [{ source: "screenshot" as const }],
  };
  assert.equal(isInvisibleTechnicalFinding(finding), false);
});

test("ordinary wording and common uses of the word code are not flagged", () => {
  assert.equal(
    isInvisibleTechnicalFinding({
      ...base,
      problem: "Le champ code promo est caché sous le total.",
      evidence: [{ source: "page_text" as const }],
    }),
    false,
  );
  assert.equal(
    isInvisibleTechnicalFinding({ ...base, evidence: [{ source: "page_text" as const }] }),
    false,
  );
});

test("accessibility and search markup findings are dropped even with a capture", () => {
  const withCapture = [{ source: "screenshot" as const }];
  for (const title of [
    "Image principale sans texte alternatif",
    "Aucune balise H1 claire",
    "Description méta manquante pour le référencement",
    "Étiquettes ARIA absentes sur les boutons",
  ]) {
    assert.equal(
      isInvisibleTechnicalFinding({ ...base, title, evidence: withCapture }),
      true,
      title,
    );
  }
});
