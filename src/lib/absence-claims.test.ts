import assert from "node:assert/strict";
import test from "node:test";
import { assertsAbsence, isUnverifiableAbsence } from "./absence-claims.ts";

const base = { title: "", problem: "", observation: "", location: "", evidence: [] as never[] };

test("detects claims that an element is missing", () => {
  assert.equal(
    assertsAbsence({ ...base, problem: "Aucun témoignage client n'est visible." }),
    true,
  );
  assert.equal(assertsAbsence({ ...base, problem: "Il n'y a pas de page tarifs." }), true);
  assert.equal(assertsAbsence({ ...base, problem: "La page manque un appel à l'action." }), true);
});

test("does not flag quality remarks", () => {
  assert.equal(assertsAbsence({ ...base, problem: "Le titre manque de contraste." }), false);
  assert.equal(assertsAbsence({ ...base, problem: "Le texte est trop petit sur mobile." }), false);
});

test("an absence seen on the first screen is kept", () => {
  const finding = {
    ...base,
    problem: "Aucun bouton d'action dans le hero.",
    location: "hero · zone du titre",
    evidence: [{ source: "screenshot" as const }],
  };
  assert.equal(isUnverifiableAbsence(finding), false);
});

test("an absence in the rest of the site is removed", () => {
  const finding = {
    ...base,
    problem: "Aucun témoignage client.",
    location: "page d'accueil · section avis",
    evidence: [{ source: "page_text" as const }],
  };
  assert.equal(isUnverifiableAbsence(finding), true);
  assert.equal(
    isUnverifiableAbsence({ ...finding, location: "footer", evidence: [{ source: "screenshot" }] }),
    true,
  );
});

test("naming the home page is not enough to count as the first screen", () => {
  const finding = {
    ...base,
    problem: "Aucun témoignage client.",
    location: "page d'accueil · section avis",
    evidence: [{ source: "screenshot" as const }],
  };
  assert.equal(isUnverifiableAbsence(finding), true);
});

test("an absence established by a computed fact is kept", () => {
  const finding = {
    ...base,
    problem: "Aucune image n'a de description.",
    location: "page d'accueil",
    evidence: [{ source: "objective_fact" as const }],
  };
  assert.equal(isUnverifiableAbsence(finding), false);
});

test("a finding that is not about absence is never removed", () => {
  assert.equal(
    isUnverifiableAbsence({ ...base, problem: "Le bouton principal est peu visible." }),
    false,
  );
});
