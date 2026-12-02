// Escáner de fugas: el repositorio es público, así que ningún archivo debe contener secretos ni rutas del sistema.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SKIP_DIRS = new Set(["node_modules", ".git", ".vercel"]);
const SKIP_FILES = new Set(["package-lock.json"]);
const TEXT_EXT = /\.(js|mjs|cjs|json|md|html|css|yml|yaml|mdc|txt|cursorignore|gitignore|gitattributes)$|^LICENSE$/;

/** Las expresiones se construyen por partes para que este archivo no se detecte a sí mismo. */
const RULES = [
  { name: "ruta de usuario de Windows", pattern: new RegExp("[A-Za-z]:\\\\" + "Users\\\\[^\\\\\\s`'\"]+", "i"), allow: (m) => /<tu-usuario>|TU_USUARIO/i.test(m) },
  { name: "ruta de usuario de Linux/macOS", pattern: new RegExp("/(?:home|Users)/[a-z0-9_.-]{3,}/", "i"), allow: () => false },
  { name: "clave de API de OpenAI", pattern: new RegExp("\\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}"), allow: () => false },
  { name: "token de GitHub", pattern: new RegExp("\\b(?:ghp|gho|ghs|ghu)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}"), allow: () => false },
  { name: "clave privada", pattern: new RegExp("-----BEGIN [A-Z ]*PRIVATE KEY-----"), allow: () => false },
];

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (!SKIP_DIRS.has(name)) yield* files(full);
    } else if (!SKIP_FILES.has(name) && TEXT_EXT.test(name)) {
      yield full;
    }
  }
}

for (const rule of RULES) {
  test(`el repositorio no contiene: ${rule.name}`, () => {
    const hits = [];
    for (const file of files(".")) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(new RegExp(rule.pattern, "g"))) {
        if (!rule.allow(match[0])) hits.push(`${relative(".", file)}: ${match[0].slice(0, 40)}`);
      }
    }
    assert.deepEqual(hits, [], `posible fuga (${rule.name}):\n${hits.join("\n")}`);
  });
}

test("el propio escáner detecta lo que debe (comprobación de las expresiones)", () => {
  const sample = (rule) => RULES.find((r) => r.name === rule).pattern;
  assert.match("C:\\" + "Users\\alguien\\proyecto", sample("ruta de usuario de Windows"));
  assert.match("sk-" + "a".repeat(30), sample("clave de API de OpenAI"));
  assert.match("ghp_" + "A".repeat(36), sample("token de GitHub"));
  assert.doesNotMatch("texto normal sin secretos", sample("clave de API de OpenAI"));
});
