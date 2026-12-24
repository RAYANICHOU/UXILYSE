import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

// Dans un gabarit SQL balisé (sql`...`), chaque ${} devient un paramètre $n.
// Un ${} entouré de guillemets simples ('${x}') produit un littéral '$n' et laisse le
// paramètre inutilisé : PostgreSQL répond « could not determine data type of parameter ».
// C'est exactement le bug qui a cassé l'onglet Audits de l'admin.
function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !name.endsWith(".test.ts") ? [path] : [];
  });
}

test("no quoted ${} inside a tagged sql template", () => {
  const offenders = [];
  for (const file of sourceFiles("src")) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/\bsql`([^`]*)`/g)) {
      if (/'\$\{/.test(match[1])) offenders.push(file);
    }
  }
  assert.deepEqual(offenders, []);
});
