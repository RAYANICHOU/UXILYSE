import assert from "node:assert/strict";
import test from "node:test";
import { detectUnauditablePage } from "./page-blockers.ts";

test("an anti-bot interstitial is detected", () => {
  const blocker = detectUnauditablePage({
    title: "Just a moment...",
    text: "Checking your browser before accessing example.com.",
  });
  assert.equal(blocker?.kind, "bot_wall");
});

test("a parked domain page is detected", () => {
  const blocker = detectUnauditablePage({
    title: "example.fr",
    text: "Ce domaine est à vendre. Contactez le propriétaire.",
  });
  assert.equal(blocker?.kind, "parked");
});

test("a real page that mentions a captcha in a long text is not blocked", () => {
  const text = `${"Contenu du site. ".repeat(200)} Nous utilisons un captcha sur le formulaire.`;
  assert.equal(detectUnauditablePage({ title: "Accueil", text }), null);
});

test("a short but normal page is not blocked", () => {
  assert.equal(
    detectUnauditablePage({ title: "Studio Lune", text: "Design de marque et sites web." }),
    null,
  );
});
