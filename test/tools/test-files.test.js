import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listTestFiles } from "../../tools/quality/test-files.mjs";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "taskflow-tests-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "a", "sub"), { recursive: true });
  mkdirSync(join(root, "b"));
  for (const file of ["a/z.test.js", "a/sub/y.test.mjs", "a/helper.js", "a/data.spec.mjs", "b/x.test.js", "b/notes.md"]) {
    writeFileSync(join(root, file), "");
  }
  return root;
}

test("listTestFiles encuentra solo *.test.js y *.test.mjs, de forma recursiva", (t) => {
  const root = fixture(t);
  const names = listTestFiles([join(root, "a"), join(root, "b")]).map((f) => f.split("/").slice(-2).join("/"));
  // Orden: carpetas en el orden dado; dentro de cada una, alfabético (sub/ se recorre antes que z.test.js).
  assert.deepEqual(names, ["sub/y.test.mjs", "a/z.test.js", "b/x.test.js"]);
});

test("listTestFiles devuelve rutas con barras normales (válidas en cualquier sistema)", (t) => {
  const root = fixture(t);
  for (const file of listTestFiles([root])) assert.equal(file.includes("\\"), false, file);
});

test("listTestFiles ordena alfabéticamente dentro de cada carpeta y es determinista", (t) => {
  const root = fixture(t);
  assert.deepEqual(listTestFiles([root]), listTestFiles([root]));
});

test("listTestFiles lanza si la carpeta no existe (en vez de ignorarlo en silencio)", () => {
  assert.throws(() => listTestFiles(["no/existe/seguro"]), /ENOENT/);
});
