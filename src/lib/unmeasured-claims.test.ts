import assert from "node:assert/strict";
import test from "node:test";
import { isUnmeasuredContrastClaim } from "./unmeasured-claims.ts";

const base = {
  title: "Contraste insuffisant du sous-titre",
  problem: "Le gris clair sur fond blanc se lit mal.",
  observation: "Le sous-titre du hero est gris clair.",
  location: "hero",
};

test("écarte un contraste jugé à l'œil sur capture", () => {
  assert.equal(isUnmeasuredContrastClaim({ ...base, evidence: [{ source: "screenshot" }] }), true);
});

test("garde un contraste établi par un fait calculé", () => {
  assert.equal(
    isUnmeasuredContrastClaim({ ...base, evidence: [{ source: "objective_fact" }] }),
    false,
  );
});

test("ignore un constat qui ne parle pas de contraste", () => {
  assert.equal(
    isUnmeasuredContrastClaim({
      ...base,
      title: "Bouton principal peu visible",
      problem: "Le bouton se confond avec la zone voisine.",
      observation: "Même taille que les liens.",
      evidence: [{ source: "screenshot" }],
    }),
    false,
  );
});
