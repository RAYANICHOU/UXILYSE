import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractSignals, selectAuditPageUrls } from "./site-signals.ts";

describe("selectAuditPageUrls", () => {
  it("chooses distinct high-value same-origin pages and drops tracking query strings", () => {
    const homepage = {
      url: "https://example.com/",
      title: "Example",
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
    const links = Array.from({ length: 550 }, (_, index) => `<a href="/page-${index}">Page</a>`)
      .join("");
    const signals = extractSignals(`<html><body>${links}</body></html>`, "https://example.com/");

    assert.equal(signals.internalLinks.length, 500);
  });
});
