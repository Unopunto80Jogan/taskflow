// La Content-Security-Policy solo es estricta (sin 'unsafe-inline') si el HTML no usa nada en línea.
// Estos tests protegen las dos mitades: la política no se debilita y el HTML no la incumple.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const html = readFileSync("public/index.html", "utf8");
const doc = new JSDOM(html).window.document;
const config = JSON.parse(readFileSync("vercel.json", "utf8"));
const global = config.headers.find((h) => h.source === "/(.*)").headers;
const header = (name) => global.find((h) => h.key.toLowerCase() === name.toLowerCase())?.value;
const csp = Object.fromEntries(
  header("Content-Security-Policy")
    .split(";")
    .map((d) => d.trim().split(/\s+/))
    .map(([name, ...values]) => [name, values])
);

test("la política exige origen propio para scripts y estilos", () => {
  assert.deepEqual(csp["script-src"], ["'self'"]);
  assert.deepEqual(csp["style-src"], ["'self'"]);
  assert.deepEqual(csp["default-src"], ["'self'"]);
});

test("la política no permite 'unsafe-inline', 'unsafe-eval' ni orígenes comodín", () => {
  const all = Object.values(csp).flat().join(" ");
  assert.doesNotMatch(all, /unsafe-inline|unsafe-eval|\*|https?:/);
});

test("la política bloquea plugins, base href, incrustación y envío de formularios a terceros", () => {
  assert.deepEqual(csp["object-src"], ["'none'"]);
  assert.deepEqual(csp["base-uri"], ["'none'"]);
  assert.deepEqual(csp["frame-ancestors"], ["'none'"]);
  assert.deepEqual(csp["form-action"], ["'self'"]);
});

test("el resto de cabeceras de seguridad están definidas", () => {
  assert.equal(header("X-Content-Type-Options"), "nosniff");
  assert.equal(header("X-Frame-Options"), "DENY");
  assert.equal(header("Referrer-Policy"), "strict-origin-when-cross-origin");
  assert.match(header("Permissions-Policy"), /camera=\(\)/);
});

test("el HTML no contiene scripts en línea", () => {
  const inline = [...doc.querySelectorAll("script")].filter((s) => !s.hasAttribute("src"));
  assert.equal(inline.length, 0, "todo script debe cargarse desde un archivo");
});

test("el HTML no contiene hojas de estilo en línea ni atributos style", () => {
  assert.equal(doc.querySelectorAll("style").length, 0);
  assert.equal(doc.querySelectorAll("[style]").length, 0);
});

test("el HTML no contiene manejadores de eventos en línea (onclick, onerror...)", () => {
  const offenders = [...doc.querySelectorAll("*")].flatMap((el) => [...el.attributes].filter((a) => /^on/i.test(a.name)).map((a) => `${el.tagName}.${a.name}`));
  assert.deepEqual(offenders, []);
});

test("el HTML no carga recursos de otros orígenes", () => {
  const external = [...doc.querySelectorAll("[src], link[href]")]
    .map((el) => el.getAttribute("src") ?? el.getAttribute("href"))
    .filter((url) => /^(https?:)?\/\//i.test(url ?? ""));
  assert.deepEqual(external, []);
});

test("el código JavaScript no usa eval, new Function ni document.write", () => {
  const files = ["app.js", "main.js", "domain/tasks.js", "domain/validation.js", "infra/storage.js", "state/store.js", "ui/view.js"];
  for (const file of files) {
    const source = readFileSync(`public/js/${file}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
    assert.doesNotMatch(source, /\beval\s*\(|new\s+Function\s*\(|document\.write\s*\(|\.innerHTML\s*=|insertAdjacentHTML/, file);
  }
});
