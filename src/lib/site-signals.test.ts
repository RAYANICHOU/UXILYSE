import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractSignals, selectAuditPageUrls } from "./site-signals.ts";

describe("selectAuditPageUrls", () => {
  it("chooses distinct high-value same-origin pages and drops tracking query strings", () => {
    const homepage = {
      url: "https://example.com/",
      title: "Example",
      documentTitle: "Example",
      description: "",
      lang: "fr",
      viewport: "",
      headings: [],
      h1Count: 0,
      imageCount: 0,
      imageAltCount: 0,
      actions: [],
      textLength: 0,
      textSample: "",
      internalLinks: [
        "https://example.com/blog?utm_source=nav",
        "https://example.com/tarifs?utm_campaign=launch",
        "https://example.com/tarifs/",
        "https://example.com/features",
        "https://example.com/login",
        "https://other.example.com/pricing",
        "https://example.com/assets/brand.svg",
      ],
      objectiveFacts: [],
    };

    assert.deepEqual(selectAuditPageUrls(homepage), [
      "https://example.com/tarifs",
      "https://example.com/features",
      "https://example.com/blog",
    ]);
    assert.deepEqual(selectAuditPageUrls(homepage, 2), [
      "https://example.com/tarifs",
      "https://example.com/features",
    ]);
    assert.deepEqual(selectAuditPageUrls(homepage, 0), []);
  });

  it("keeps every eligible page, including multiple pages in the same section", () => {
    const homepage = {
      url: "https://example.com/",
      title: "Example",
      documentTitle: "Example",
      description: "",
      lang: "fr",
      viewport: "",
      headings: [],
      h1Count: 0,
      imageCount: 0,
      imageAltCount: 0,
      actions: [],
      textLength: 0,
      textSample: "",
      internalLinks: [
        "https://example.com/blog/article-1",
        "https://example.com/blog/article-2",
        "https://example.com/blog/article-3",
      ],
      objectiveFacts: [],
    };

    assert.deepEqual(selectAuditPageUrls(homepage), homepage.internalLinks);
  });

  it("extracts only links on the same origin", () => {
    const signals = extractSignals(
      `<html><head><title>Example</title></head><body>
        <a href="/pricing?source=nav#plans">Tarifs</a>
        <a href="https://example.com:8443/pricing">Autre origine</a>
        <a href="https://external.example/pricing">Externe</a>
      </body></html>`,
      "https://example.com/",
    );

    assert.deepEqual(signals.internalLinks, ["https://example.com/pricing"]);
  });

  it("extracts up to 500 distinct same-origin links from a page", () => {
    const links = Array.from(
      { length: 550 },
      (_, index) => `<a href="/page-${index}">Page</a>`,
    ).join("");
    const signals = extractSignals(`<html><body>${links}</body></html>`, "https://example.com/");

    assert.equal(signals.internalLinks.length, 500);
  });

  it("extracts objective page, image, link, and form-label facts", () => {
    const signals = extractSignals(
      `<html lang="fr"><head>
        <title>Offre Exemple</title>
        <meta name="description" content="Découvrez notre offre">
        <meta name="viewport" content="width=device-width, initial-scale=1">
      </head><body>
        <h1>Une offre simple</h1>
        <img src="/hero.jpg"><img src="/decorative.svg" alt=""><img data-alt="not an alt attribute">
        <a href="/plans?utm_source=nav"><svg></svg></a>
        <a href="/contact" aria-label="Nous contacter"></a>
        <label for="email">E-mail</label><input id="email" type="email">
        <textarea name="message"></textarea>
      </body></html>`,
      "https://example.com/",
    );

    assert.equal(signals.documentTitle, "Offre Exemple");
    assert.equal(signals.description, "Découvrez notre offre");
    assert.equal(signals.viewport, "width=device-width, initial-scale=1");
    assert.ok(signals.objectiveFacts.includes("Titres principaux repérés: 1"));
    assert.ok(
      signals.objectiveFacts.some((fact) =>
        fact.includes('lien sans intitulé clair vers "/plans"'),
      ),
    );
    assert.ok(
      signals.objectiveFacts.some((fact) =>
        fact.includes("sans intitulé clair repéré: 1 (zone de texte 2)"),
      ),
    );
    assert.ok(
      signals.objectiveFacts.some((fact) => fact.includes("description textuelle manquante: 2")),
    );
    assert.ok(
      signals.objectiveFacts.some((fact) => fact.includes("description volontairement vide: 1")),
    );
    assert.doesNotMatch(signals.objectiveFacts.join(" "), /\b(?:html|meta|viewport|h1|alt|dom)\b/i);
  });
});
