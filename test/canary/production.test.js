// TESTS CANARY: comprueban que la web DESPLEGADA está sana. No prueban el código, prueban el despliegue.
//
//   npm run test:canary                                  -> contra producción
//   BASE_URL=http://localhost:3000 npm run test:canary   -> contra un servidor local (npm run serve)
//
// Cada test es independiente y falla con un mensaje que dice QUÉ se ha roto y dónde.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { extractRelativeImports, fetchWithRetry, firstMatch } from "../../tools/canary/lib.mjs";

const BASE_URL = (process.env.BASE_URL || "https://taskflow-eosin-five.vercel.app").replace(/\/+$/, "");
const MAX_MS = Number(process.env.CANARY_MAX_MS || 3000);
const url = (path) => `${BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;

/** @type {Awaited<ReturnType<typeof fetchWithRetry>>} */
let home;

before(async () => {
  console.log(`# Canary contra ${BASE_URL}`);
  home = await fetchWithRetry(url("/"));
});

test("la página principal responde 200 con HTML", () => {
  assert.equal(home.status, 200, `GET / devolvió ${home.status}`);
  assert.match(home.headers.get("content-type") ?? "", /text\/html/);
});

test("el HTML contiene la estructura esencial de la aplicación", () => {
  assert.match(home.text, /<title>TaskFlow<\/title>/);
  for (const id of ["task-form", "task-input", "task-priority", "task-list", "task-template", "stat-total", "stat-progress", "clear-completed"]) {
    assert.ok(home.text.includes(`id="${id}"`), `falta el elemento #${id} en el HTML desplegado`);
  }
  assert.match(home.text, /<html[^>]*lang="es"/);
  assert.match(home.text, /name="viewport"/);
});

test("el CSS enlazado se sirve, es CSS y contiene las clases de Tailwind que usa la app", async () => {
  const href = firstMatch(home.text, /<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/);
  assert.ok(href, "no hay <link rel=stylesheet> en el HTML");
  const css = await fetchWithRetry(url(`/${href}`));
  assert.equal(css.status, 200, `CSS ${href} devolvió ${css.status}`);
  assert.match(css.headers.get("content-type") ?? "", /text\/css/);
  assert.ok(css.text.length > 5000, `CSS sospechosamente pequeño (${css.text.length} bytes): ¿se ejecutó npm run build?`);
  assert.ok(css.text.includes("--tw-"), "no parece CSS generado por Tailwind");
  for (const cls of [".bg-primary", ".md\\:flex-row", ".line-through", ".sr-only"]) {
    assert.ok(css.text.includes(cls), `falta la clase ${cls} en el CSS desplegado`);
  }
});

test("el grafo completo de módulos JavaScript se sirve (ningún import roto)", async () => {
  const entry = firstMatch(home.text, /<script[^>]*type="module"[^>]*src="([^"]+)"/);
  assert.ok(entry, 'no hay <script type="module" src> en el HTML');

  const visited = new Set();
  const queue = [new URL(entry, url("/")).href];
  const problems = [];
  while (queue.length > 0) {
    const moduleUrl = /** @type {string} */ (queue.shift());
    if (visited.has(moduleUrl)) continue;
    visited.add(moduleUrl);
    const response = await fetchWithRetry(moduleUrl);
    if (response.status !== 200) {
      problems.push(`${moduleUrl} -> HTTP ${response.status}`);
      continue;
    }
    if (!/javascript/.test(response.headers.get("content-type") ?? "")) {
      problems.push(`${moduleUrl} -> content-type ${response.headers.get("content-type")} (los módulos ES exigen JavaScript)`);
    }
    for (const relative of extractRelativeImports(response.text)) queue.push(new URL(relative, moduleUrl).href);
  }
  assert.deepEqual(problems, [], `módulos con problemas:\n${problems.join("\n")}`);
  assert.ok(visited.size >= 2, `solo se encontró ${visited.size} módulo(s): ¿se está recorriendo bien el grafo?`);
  console.log(`# módulos verificados: ${visited.size}`);
});

test(`la página principal responde en menos de ${MAX_MS} ms (mediana de 3 peticiones)`, async () => {
  const times = [];
  for (let i = 0; i < 3; i++) times.push((await fetchWithRetry(url("/"), { retries: 0 })).ms);
  times.sort((a, b) => a - b);
  console.log(`# latencia (ms): ${times.join(", ")}`);
  assert.ok(times[1] < MAX_MS, `mediana ${times[1]} ms supera el umbral de ${MAX_MS} ms`);
});

test("una ruta inexistente devuelve 404 (no un 200 que oculte errores)", async () => {
  const response = await fetchWithRetry(url("/esta-ruta-no-existe-canary"));
  assert.equal(response.status, 404);
});

test("SEGURIDAD: no se exponen archivos de configuración ni secretos", async () => {
  const sensitive = ["/.env", "/.git/config", "/package.json", "/package-lock.json", "/tailwind.config.cjs", "/vercel.json", "/.cursor/mcp.json", "/node_modules/.package-lock.json"];
  const exposed = [];
  for (const path of sensitive) {
    const response = await fetchWithRetry(url(path));
    if (response.status === 200) exposed.push(path);
  }
  assert.deepEqual(exposed, [], `archivos que no deberían ser públicos pero responden 200: ${exposed.join(", ")}`);
});

test("SEGURIDAD: se envían las cabeceras de seguridad (CSP estricta, nosniff, anti-iframe...)", () => {
  const header = (name) => home.headers.get(name) ?? "";
  const csp = header("content-security-policy");
  assert.ok(csp, "falta Content-Security-Policy");
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/, "la política no debe permitir código en línea");
  assert.equal(header("x-content-type-options"), "nosniff");
  assert.equal(header("x-frame-options"), "DENY");
  assert.match(header("referrer-policy"), /strict-origin/);
  assert.match(header("permissions-policy"), /camera=\(\)/);
});

test("SEGURIDAD: se sirve por HTTPS cuando el destino es remoto", { skip: BASE_URL.startsWith("http://localhost") }, () => {
  assert.ok(BASE_URL.startsWith("https://"), `BASE_URL no es HTTPS: ${BASE_URL}`);
});
