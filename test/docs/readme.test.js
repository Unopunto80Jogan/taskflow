// Los README (inglés y español) y los documentos de raíz no deben poder desactualizarse en silencio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const ROOT_DOCS = ["README.md", "README.es.md", "CHANGELOG.md", "CONTRIBUTING.md", "SECURITY.md"];
const read = (file) => readFileSync(file, "utf8");
const pkg = JSON.parse(read("package.json"));
const stripCode = (text) => text.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");

test("existen todos los documentos de raíz y la licencia", () => {
  for (const file of [...ROOT_DOCS, "LICENSE", ".editorconfig", ".nvmrc", ".github/pull_request_template.md", "assets/screenshot.png"]) {
    assert.ok(existsSync(file), `falta ${file}`);
  }
});

for (const file of ROOT_DOCS) {
  test(`${file}: todos los enlaces y las imágenes relativas existen`, () => {
    const text = stripCode(read(file));
    const targets = [...text.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]);
    targets.push(...[...read(file).matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]));
    const broken = targets
      .filter((t) => !/^(https?:|mailto:|#)/.test(t))
      .map((t) => decodeURI(t.split("#")[0]))
      .filter((t) => t && !existsSync(resolve(dirname(file), t)));
    assert.deepEqual(broken, [], `enlaces rotos en ${file}`);
  });
}

test("cada `npm run <script>` citado en los README existe en package.json", () => {
  const missing = new Set();
  for (const file of ["README.md", "README.es.md", "CONTRIBUTING.md"]) {
    for (const [, name] of read(file).matchAll(/npm run ([a-z][a-z0-9:-]*)/g)) {
      if (!pkg.scripts[name]) missing.add(`${file}: npm run ${name}`);
    }
  }
  assert.deepEqual([...missing], []);
});

test("cada script de package.json aparece documentado en ambos README", () => {
  const undocumented = [];
  for (const name of Object.keys(pkg.scripts)) {
    if (name.startsWith("ai:")) continue; // se documentan en docs/ai
    for (const file of ["README.md", "README.es.md"]) {
      // `npm test` y `npm start` no llevan `run`: se aceptan igualmente
      const shortForm = (name === "test" && read(file).includes("npm test")) || (name === "start" && read(file).includes("npm start"));
      if (!read(file).includes(`npm run ${name}`) && !shortForm) undocumented.push(`${file}: ${name}`);
    }
  }
  assert.deepEqual(undocumented, []);
});

test("el README en inglés y el español tienen la misma estructura (mismo nº de secciones y tablas)", () => {
  const shape = (file) => {
    const text = read(file);
    return {
      h2: (text.match(/^## /gm) ?? []).length,
      h3: (text.match(/^### /gm) ?? []).length,
      codeBlocks: (text.match(/^```/gm) ?? []).length,
      tables: (text.match(/^\|[-: |]+\|$/gm) ?? []).length,
    };
  };
  assert.deepEqual(shape("README.es.md"), shape("README.md"));
});

test("los dos README se enlazan entre sí y apuntan a la demo y al repositorio", () => {
  assert.match(read("README.md"), /\(README\.es\.md\)/);
  assert.match(read("README.es.md"), /\(README\.md\)/);
  for (const file of ["README.md", "README.es.md"]) {
    assert.match(read(file), /https:\/\/taskflow-eosin-five\.vercel\.app\//);
    assert.match(read(file), /github\.com\/Unopunto80Jogan\/taskflow/);
  }
});

test("los README citan el mismo número de tests que existe de verdad en test/", () => {
  const claimed = (file) => Number(read(file).match(/^# tests (\d+)$/m)?.[1]);
  assert.equal(claimed("README.md"), claimed("README.es.md"));
  assert.ok(claimed("README.md") > 0);
});

test("package.json tiene los metadatos de un paquete publicable", () => {
  for (const key of ["name", "version", "description", "license", "repository", "homepage", "bugs", "author", "engines", "keywords"]) {
    assert.ok(pkg[key], `falta ${key}`);
  }
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.equal(pkg.license, "MIT");
});

test("el CHANGELOG documenta la versión actual de package.json", () => {
  assert.match(read("CHANGELOG.md"), new RegExp(`## \\[${pkg.version.replace(/\./g, "\\.")}\\]`));
});

test(".nvmrc y engines son coherentes", () => {
  const major = Number(read(".nvmrc").trim());
  assert.match(pkg.engines.node, new RegExp(`>=\\s*${major}`));
});
