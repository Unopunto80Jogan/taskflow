// TESTS CANARY: comprueban que la web DESPLEGADA está sana. No prueban el código, prueban el despliegue.
//
//   npm run test:canary                                  -> contra producción
//   BASE_URL=http://localhost:3000 npm run test:canary   -> contra un servidor local (npm start)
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

/**
 * Recorre el grafo de módulos ES que carga una página (sus <script type="module"> y todos sus imports relativos).
 * @param {string} html HTML de la página @param {string} pageUrl URL de la página
 */
async function crawlModules(html, pageUrl) {
  const entry = firstMatch(html, /<script[^>]*type="module"[^>]*src="([^"]+)"/);
  assert.ok(entry, 'no hay <script type="module" src> en el HTML');
  const visited = new Set();
  const queue = [new URL(entry, pageUrl).href];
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
  return { visited, problems };
}

test("el grafo completo de módulos JavaScript se sirve (ningún import roto)", async () => {
  const { visited, problems } = await crawlModules(home.text, url("/"));
  assert.deepEqual(problems, [], `módulos con problemas:\n${problems.join("\n")}`);
  assert.ok(visited.size >= 2, `solo se encontró ${visited.size} módulo(s): ¿se está recorriendo bien el grafo?`);
  console.log(`# módulos verificados: ${visited.size}`);
});

test("el panel de estadísticas se sirve, con su estructura, y su grafo de módulos no tiene imports rotos", async () => {
  const page = await fetchWithRetry(url("/dashboard.html"));
  assert.equal(page.status, 200, `GET /dashboard.html devolvió ${page.status}: ¿se desplegó la versión con el panel?`);
  assert.match(page.headers.get("content-type") ?? "", /text\/html/);
  for (const id of ["hero-value", "kpis", "charts", "f-period", "f-priority", "f-label", "f-assignee", "card-weekly", "card-recent"]) {
    assert.ok(page.text.includes(`id="${id}"`), `falta el elemento #${id} en el panel desplegado`);
  }
  const { visited, problems } = await crawlModules(page.text, url("/dashboard.html"));
  assert.deepEqual(problems, [], `módulos del panel con problemas:\n${problems.join("\n")}`);
  assert.ok(visited.size >= 3, `solo se encontró ${visited.size} módulo(s) del panel`);
  console.log(`# módulos del panel verificados: ${visited.size}`);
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
  const sensitive = ["/.env", "/.git/config", "/package.json", "/package-lock.json", "/tailwind.config.cjs", "/vercel.json", "/.cursor/mcp.json", "/node_modules/.package-lock.json", "/server/.env", "/server/package.json", "/server/src/index.js", "/Dockerfile", "/docker-compose.yml"];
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

test("SEGURIDAD: se sirve por HTTPS cuando el destino es remoto", { skip: /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])/.test(BASE_URL) }, () => {
  assert.ok(BASE_URL.startsWith("https://"), `BASE_URL no es HTTPS: ${BASE_URL}`);
});

// ================================================================ API REST (Fase 3)
// Solo comprueban lo que NO modifica datos: una lectura y peticiones que el servidor debe rechazar.
const apiUrl = (path) => url(`/api/v1${path}`);

/** Los 16 campos de una tarea (v3.1). */
const TASK_KEYS = ["assignee", "checklist", "completed", "completedAt", "createdAt", "description", "dueDate", "id", "labels", "priority", "recurrence", "startDate", "status", "timeSpentMs", "timerStartedAt", "title"];
/** Si se define (el workflow lo hace en producción), /health debe declarar exactamente este almacenamiento. */
const EXPECT_STORAGE = process.env.EXPECT_STORAGE || "";

/** Petición con tiempo máximo; para las que no se reintentan (POST). */
async function send(path, { method = "GET", headers = {}, body } = {}) {
  const res = await fetch(apiUrl(path), { method, headers, body, signal: AbortSignal.timeout(10_000) });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* no era JSON */
  }
  return { status: res.status, headers: res.headers, text, json };
}

test("API: /health responde 200 y dice que está viva", async () => {
  const res = await send("/health");
  assert.equal(res.status, 200, `GET /api/v1/health devolvió ${res.status}: ¿está desplegado el backend?`);
  assert.equal(res.json?.status, "ok");
  assert.match(res.json?.version ?? "", /^\d+\.\d+\.\d+$/);
});

test("API: /health declara el almacenamiento y, si se exige, es el esperado (una base de datos que no llega no pasa inadvertida)", async () => {
  const res = await send("/health");
  assert.ok(["postgres", "memory"].includes(res.json?.storage), `storage inesperado: ${res.json?.storage}`);
  if (EXPECT_STORAGE) assert.equal(res.json.storage, EXPECT_STORAGE, `se esperaba storage=${EXPECT_STORAGE}: ¿llega DATABASE_URL al despliegue?`);
});

test("API: /ready responde 200 (puede recibir tráfico)", async () => {
  const res = await send("/ready");
  assert.equal(res.status, 200);
  assert.equal(res.json?.status, "ready");
});

test("API: GET /tasks devuelve una lista JSON", async () => {
  const res = await send("/tasks");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") ?? "", /application\/json/);
  assert.ok(Array.isArray(res.json), "debe ser un array");
  for (const task of res.json) {
    assert.deepEqual(Object.keys(task).sort(), TASK_KEYS, "forma de tarea inesperada");
  }
});

test("API: un POST sin título se rechaza con 400 y un error estructurado (y no crea nada)", async () => {
  const before = (await send("/tasks")).json.length;
  const res = await send("/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  assert.equal(res.status, 400);
  assert.equal(res.json?.error?.code, "VALIDATION_ERROR");
  assert.equal(res.json.error.details?.[0]?.field, "title");
  assert.equal((await send("/tasks")).json.length, before, "una petición inválida no debe crear tareas");
});

test("API: un DELETE de una tarea que no existe devuelve 404 (y no borra nada)", async () => {
  const res = await send("/tasks/canary-no-existe", { method: "DELETE" });
  assert.equal(res.status, 404);
  assert.equal(res.json?.error?.code, "NOT_FOUND");
});

test("API: una ruta inexistente bajo /api devuelve 404 en JSON", async () => {
  const res = await send("/canary-no-existe");
  assert.equal(res.status, 404);
  assert.equal(res.json?.error?.code, "ROUTE_NOT_FOUND");
});

test("SEGURIDAD API: los errores no filtran trazas ni detalles técnicos", async () => {
  for (const res of [await send("/tasks/%E0%A4%A"), await send("/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"title":' })]) {
    assert.ok(res.status >= 400 && res.status < 500, `se esperaba un 4xx y llegó ${res.status}`);
    assert.doesNotMatch(res.text, /at \w+.*\(.*:\d+:\d+\)|node_modules|\.js:\d+|stack/i, "la respuesta parece contener una traza");
  }
});

test("SEGURIDAD API: CORS no está abierto a cualquier origen", async () => {
  const res = await send("/tasks", { headers: { Origin: "https://sitio-malicioso.example" } });
  const allowed = res.headers.get("access-control-allow-origin");
  assert.notEqual(allowed, "*", "la API no debe responder con Access-Control-Allow-Origin: *");
  assert.notEqual(allowed, "https://sitio-malicioso.example", "un origen no autorizado no debe aceptarse");
});

test("SEGURIDAD API: las respuestas no se cachean, no anuncian la tecnología y llevan las cabeceras de seguridad", async () => {
  const res = await send("/tasks");
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("x-powered-by"), null);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.match(res.headers.get("content-security-policy") ?? "", /default-src 'self'/);
});

test("API: informa del límite de peticiones y de su identificador de petición", async () => {
  const res = await send("/tasks");
  assert.ok(Number(res.headers.get("ratelimit-limit")) > 0, "falta RateLimit-Limit");
  assert.ok(res.headers.get("x-request-id"), "falta X-Request-Id");
});

test("API: GET /stats devuelve el informe completo con su forma y las opciones de los filtros", async () => {
  const res = await send("/stats");
  assert.equal(res.status, 200, `GET /api/v1/stats devolvió ${res.status}`);
  assert.match(res.headers.get("content-type") ?? "", /application\/json/);
  for (const key of ["generatedAt", "totals", "deadlines", "cycleTime", "timeTracking", "checklist", "byPriority", "byLabel", "byAssignee", "weekly", "recentlyCompleted", "filters", "facets"]) {
    assert.ok(key in res.json, `falta ${key} en el informe`);
  }
  assert.equal(typeof res.json.totals.total, "number");
  assert.equal(res.json.weekly.length, 8, "la tendencia semanal son 8 semanas");
  assert.deepEqual(res.json.filters, {});
  assert.ok(Array.isArray(res.json.facets.labels) && Array.isArray(res.json.facets.assignees));
});

test("API: GET /stats rechaza filtros inválidos con un 400 estructurado", async () => {
  for (const query of ["priority=urgente", "otro=1", "from=2026-02-30"]) {
    const res = await send(`/stats?${query}`);
    assert.equal(res.status, 400, query);
    assert.equal(res.json?.error?.code, "VALIDATION_ERROR", query);
  }
});

test("API: GET /tasks/export descarga el archivo en JSON y en CSV (y rechaza otros formatos)", async () => {
  const json = await send("/tasks/export");
  assert.equal(json.status, 200);
  assert.match(json.headers.get("content-disposition") ?? "", /^attachment; filename="taskflow-\d{4}-\d{2}-\d{2}\.json"$/);
  assert.equal(json.json?.format, "taskflow-tasks");
  assert.ok(Array.isArray(json.json?.tasks));
  const csv = await send("/tasks/export?format=csv");
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get("content-type") ?? "", /text\/csv/);
  // fetch descarta el BOM al decodificar; que el archivo lo lleve ya lo prueba test/server/transfer.test.js
  assert.ok(csv.text.replace(/^\uFEFF/, "").startsWith("title,description,status,priority,"), "el CSV debe empezar por la cabecera de columnas");
  assert.equal((await send("/tasks/export?format=xml")).status, 400);
});

test("API: POST /tasks/import rechaza un archivo inválido sin importar nada (todo o nada)", async () => {
  const before = (await send("/tasks")).json.length;
  const res = await send("/tasks/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tasks: [{ title: "canary" }, { title: "" }] }) });
  assert.equal(res.status, 400);
  assert.equal(res.json?.error?.details?.[0]?.field, "tasks[1].title");
  assert.equal((await send("/tasks")).json.length, before, "una importación inválida no debe crear tareas");
});
