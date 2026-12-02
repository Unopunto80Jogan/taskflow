import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { createStaticServer, loadHeaders } from "../../tools/quality/serve-with-headers.mjs";

const headers = loadHeaders(resolve("vercel.json"));
const server = createStaticServer({ root: resolve("public"), headers });
let base = "";

before(async () => {
  await new Promise((done) => server.listen(0, done));
  base = `http://localhost:${server.address().port}`;
});
after(() => new Promise((done) => server.close(done)));

test("loadHeaders lee las cabeceras de seguridad de vercel.json", () => {
  for (const key of ["Content-Security-Policy", "X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy"]) {
    assert.ok(headers[key], `falta ${key}`);
  }
});

test("sirve index.html en / con el tipo correcto y TODAS las cabeceras de seguridad", async () => {
  const response = await fetch(`${base}/`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/html/);
  for (const [key, value] of Object.entries(headers)) assert.equal(response.headers.get(key), value, key);
  assert.match(await response.text(), /<title>TaskFlow<\/title>/);
});

test("los módulos JavaScript se sirven con tipo JavaScript", async () => {
  const response = await fetch(`${base}/js/main.js`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /javascript/);
});

test("las respuestas de error también llevan las cabeceras de seguridad", async () => {
  const response = await fetch(`${base}/no-existe`);
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
});

test("SEGURIDAD: no sirve archivos fuera de public (path traversal)", async () => {
  for (const path of ["/../package.json", "/%2e%2e/package.json", "/..%2fpackage.json", "/js/../../package.json", "/%00"]) {
    const response = await fetch(`${base}${path}`);
    const body = await response.text();
    assert.notEqual(response.status, 200, `${path} devolvió 200`);
    assert.doesNotMatch(body, /"name":\s*"taskflow"/, `${path} filtró package.json`);
  }
});

test("una carpeta sin index devuelve 404 y no un listado", async () => {
  const response = await fetch(`${base}/js/`);
  assert.equal(response.status, 404);
});
