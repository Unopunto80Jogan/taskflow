// La documentación también se prueba: todos los enlaces relativos de docs/ai deben apuntar a algo que existe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const DOCS = resolve("docs/ai");

function markdownFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return markdownFiles(full);
    return name.endsWith(".md") ? [full] : [];
  });
}

/** Quita bloques de código para no interpretar como enlaces el contenido de ejemplos. */
const stripCode = (text) => text.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");

for (const file of markdownFiles(DOCS)) {
  const rel = file.slice(DOCS.length + 1).replace(/\\/g, "/");
  test(`enlaces de docs/ai/${rel}`, () => {
    const text = stripCode(readFileSync(file, "utf8"));
    const broken = [];
    for (const [, raw] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(https?:|mailto:|#)/.test(raw)) continue;
      const target = decodeURI(raw.split("#")[0]);
      if (target && !existsSync(resolve(dirname(file), target))) broken.push(raw);
    }
    assert.deepEqual(broken, [], `enlaces rotos en ${rel}`);
  });
}
