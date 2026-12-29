import assert from "node:assert/strict";
import test from "node:test";
import { dropAbsenceSentences } from "./absence-claims.ts";
import { averageScore } from "./audit-types.ts";

test("le score global est la moyenne arrondie des critères présents", () => {
  assert.equal(averageScore({ valueProposition: 75, guidance: 80 }), 78);
  assert.equal(averageScore({}), null);
});

test("retire les phrases qui affirment un manque", () => {
  assert.equal(
    dropAbsenceSentences("Le site est clair. Le catalogue manque de preuve sociale visible."),
    "Le site est clair.",
  );
});
