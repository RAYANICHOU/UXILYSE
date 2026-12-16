import assert from "node:assert/strict";
import { test } from "node:test";
import { collectNonVerified, validateFindingEvidence } from "./audit-evidence.ts";
import { extractSignals } from "./site-signals.ts";

const page = extractSignals(
  `<html lang="fr"><head><title>Le titre exact</title></head>
    <body><h1>Une proposition visible</h1><a href="/sans-nom"></a></body></html>`,
  "https://example.com/",
);

test("keeps evidence only when its page quote or objective fact is present", () => {
  const evidence = validateFindingEvidence(
    [
      {
        source: "page_text",
        reference: page.url,
        excerpt: "Une proposition visible",
      },
      {
        source: "objective_fact",
        reference: page.url,
        excerpt: 'Liens sans intitulé clair repérés: 1 (lien sans intitulé clair vers "/sans-nom")',
      },
      {
        source: "page_text",
        reference: page.url,
        excerpt: "un élément inventé par le modèle",
      },
      {
        source: "page_text",
        reference: "https://unrelated.example/",
        excerpt: "Une proposition visible",
      },
    ],
    { pages: [page], captures: [] },
  );

  assert.equal(evidence.length, 2);
  assert.equal(evidence[0]?.source, "page_text");
  assert.equal(evidence[1]?.source, "objective_fact");
});

test("accepts screenshot evidence only when it references an analyzed capture", () => {
  const sources = { pages: [], captures: ["capture-1"] };
  assert.equal(
    validateFindingEvidence(
      [
        {
          source: "screenshot",
          reference: "capture-1",
          excerpt: "Le bouton principal est masqué dans la capture",
        },
      ],
      sources,
    ).length,
    1,
  );
  assert.deepEqual(
    validateFindingEvidence(
      [
        {
          source: "screenshot",
          reference: "capture-2",
          excerpt: "Le bouton principal est masqué dans la capture",
        },
      ],
      sources,
    ),
    [],
  );
});

test("adds limits that cannot be observed from the supplied data", () => {
  const screenshotOnly = collectNonVerified(
    Array.from({ length: 12 }, (_, i) => `limite ${i}`),
    false,
  );
  const pageAudit = collectNonVerified([], true);

  assert.ok(screenshotOnly.some((item) => item.includes("captures seules")));
  assert.ok(pageAudit.some((item) => item.includes("parcours complets")));
  assert.ok(screenshotOnly.some((item) => item.includes("aides à la lecture")));
});
