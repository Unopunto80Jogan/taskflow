// Tests de contrato: la documentación de la API (OpenAPI y colección de Postman) NO puede desactualizarse.
// Se comprueba contra el servidor real, con un validador mínimo de esquemas (sin dependencias).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createTaskController } from "../../server/src/controllers/task.controller.js";
import { createStatsRouter, createTaskRouter } from "../../server/src/routes/task.routes.js";
import { createTaskService } from "../../server/src/services/task.service.js";
import { startTestServer } from "./harness.mjs";

const spec = JSON.parse(readFileSync("docs/api/openapi.json", "utf8"));
const collection = JSON.parse(readFileSync("docs/api/TaskFlow.postman_collection.json", "utf8"));
const API = "/api/v1";
const METHODS = ["get", "post", "put", "patch", "delete"];

// --- Validador mínimo de JSON Schema (solo lo que usa nuestra especificación) ---------------------------------

/** @param {string} ref */
function resolveRef(ref) {
  assert.ok(ref.startsWith("#/"), `referencia no soportada: ${ref}`);
  return ref
    .slice(2)
    .split("/")
    .reduce((node, key) => {
      assert.ok(node && key in node, `referencia rota: ${ref}`);
      return node[key];
    }, spec);
}

/**
 * Devuelve la lista de incumplimientos de `value` respecto a `schema` (vacía si cumple).
 * @param {any} schema @param {unknown} value @param {string} [path]
 * @returns {string[]}
 */
function violations(schema, value, path = "$") {
  if (schema.$ref) return violations(resolveRef(schema.$ref), value, path);
  const found = [];
  if (schema.enum && !schema.enum.includes(value)) found.push(`${path}: ${JSON.stringify(value)} no está en ${JSON.stringify(schema.enum)}`);
  const types = { null: (v) => v === null, string: (v) => typeof v === "string", integer: (v) => Number.isInteger(v), number: (v) => typeof v === "number", boolean: (v) => typeof v === "boolean", array: Array.isArray, object: (v) => typeof v === "object" && v !== null && !Array.isArray(v) };
  const kinds = [].concat(schema.type ?? []);
  const kind = kinds.find((candidate) => types[candidate](value));
  if (kinds.length > 0 && kind === undefined) return [...found, `${path}: se esperaba ${kinds.join(" o ")} y llegó ${JSON.stringify(value)}`];
  if (kind === "integer" && schema.minimum !== undefined && /** @type {number} */ (value) < schema.minimum) found.push(`${path}: menor que ${schema.minimum}`);
  if (kind === "string") {
    if (schema.pattern && !new RegExp(schema.pattern).test(/** @type {string} */ (value))) found.push(`${path}: no cumple el patrón ${schema.pattern}`);
    if (schema.minLength !== undefined && /** @type {string} */ (value).length < schema.minLength) found.push(`${path}: más corto que ${schema.minLength}`);
    if (schema.maxLength !== undefined && /** @type {string} */ (value).length > schema.maxLength) found.push(`${path}: más largo que ${schema.maxLength}`);
  }
  if (kind === "array" && schema.maxItems !== undefined && /** @type {unknown[]} */ (value).length > schema.maxItems) found.push(`${path}: más de ${schema.maxItems} elementos`);
  if (kind === "array") /** @type {unknown[]} */ (value).forEach((item, i) => found.push(...violations(schema.items, item, `${path}[${i}]`)));
  if (kind === "object") {
    const object = /** @type {Record<string, unknown>} */ (value);
    for (const key of schema.required ?? []) if (!(key in object)) found.push(`${path}: falta ${key}`);
    if (schema.minProperties !== undefined && Object.keys(object).length < schema.minProperties) found.push(`${path}: necesita al menos ${schema.minProperties} propiedades`);
    for (const [key, sub] of Object.entries(schema.properties ?? {})) if (key in object) found.push(...violations(sub, object[key], `${path}.${key}`));
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(object)) if (!(key in (schema.properties ?? {}))) found.push(`${path}: propiedad no documentada "${key}"`);
    }
  }
  return found;
}

/** Esquema documentado para una respuesta (resolviendo $ref a components.responses), o null si no tiene cuerpo. */
function documentedSchema(operation, status) {
  let response = operation.responses[status];
  if (response?.$ref) response = resolveRef(response.$ref);
  return response?.content?.["application/json"]?.schema ?? null;
}

// --- Estructura de la especificación --------------------------------------------------------------------------

test("OpenAPI: es 3.1, cada operación tiene operationId único y todas las referencias se resuelven", () => {
  assert.equal(spec.openapi, "3.1.0");
  assert.equal(spec.info.version, JSON.parse(readFileSync("package.json", "utf8")).version, "la versión de la API coincide con la del paquete");
  const ids = [];
  const refs = [];
  JSON.stringify(spec, (key, value) => (key === "$ref" ? (refs.push(value), value) : value));
  for (const [path, item] of Object.entries(spec.paths)) {
    for (const method of METHODS.filter((m) => item[m])) {
      const operation = item[method];
      assert.ok(operation.operationId, `${method} ${path} sin operationId`);
      assert.ok(Object.keys(operation.responses).length > 0, `${method} ${path} sin respuestas`);
      ids.push(operation.operationId);
    }
  }
  assert.equal(new Set(ids).size, ids.length, "operationId repetido");
  for (const ref of refs) assert.doesNotThrow(() => resolveRef(ref), ref);
});

test("OpenAPI: las rutas documentadas son EXACTAMENTE las que tiene el router (nada sin documentar, nada inventado)", () => {
  const controller = createTaskController({ taskService: createTaskService() });
  const implemented = new Set();
  for (const [router, prefix] of /** @type {Array<[any, string]>} */ ([[createTaskRouter(controller), "/tasks"], [createStatsRouter(controller), "/stats"]])) {
    for (const layer of router.stack) {
      if (!layer.route) continue;
      const path = layer.route.path === "/" ? prefix : `${prefix}${layer.route.path.replace(/:(\w+)/g, "{$1}")}`;
      for (const method of Object.keys(layer.route.methods)) if (METHODS.includes(method)) implemented.add(`${method.toUpperCase()} ${path}`);
    }
  }
  implemented.add("GET /health");
  implemented.add("GET /ready");
  const documented = new Set();
  for (const [path, item] of Object.entries(spec.paths)) for (const method of METHODS.filter((m) => item[m])) documented.add(`${method.toUpperCase()} ${path}`);
  assert.deepEqual([...documented].sort(), [...implemented].sort());
});

// --- El servidor real cumple lo documentado -------------------------------------------------------------------

/** Un caso de prueba por operación y código de estado documentado que se pueda provocar. */
const PROBES = [
  { op: "getHealth", status: 200, run: (c) => c("GET", `${API}/health`) },
  { op: "getReady", status: 200, run: (c) => c("GET", `${API}/ready`) },
  { op: "listTasks", status: 200, run: (c) => c("GET", `${API}/tasks`) },
  { op: "createTask", status: 201, run: (c) => c("POST", `${API}/tasks`, { title: "Contrato", priority: "low" }) },
  { op: "createTask", status: 400, run: (c) => c("POST", `${API}/tasks`, {}) },
  { op: "createTask", status: 413, run: (c) => c("POST", `${API}/tasks`, JSON.stringify({ title: "x".repeat(20_000) }), { "Content-Type": "application/json" }) },
  { op: "createTask", status: 415, run: (c) => c("POST", `${API}/tasks`, "x", { "Content-Type": "text/plain" }) },
  { op: "deleteCompletedTasks", status: 204, run: (c) => c("DELETE", `${API}/tasks?completed=true`) },
  { op: "deleteCompletedTasks", status: 400, run: (c) => c("DELETE", `${API}/tasks`) },
  { op: "getTask", status: 200, needsTask: true, run: (c, id) => c("GET", `${API}/tasks/${id}`) },
  { op: "getTask", status: 404, run: (c) => c("GET", `${API}/tasks/no-existe`) },
  { op: "replaceTask", status: 200, needsTask: true, run: (c, id) => c("PUT", `${API}/tasks/${id}`, { title: "R", priority: "high", completed: true }) },
  { op: "replaceTask", status: 400, run: (c) => c("PUT", `${API}/tasks/x`, { title: "R" }) },
  { op: "replaceTask", status: 404, run: (c) => c("PUT", `${API}/tasks/no-existe`, { title: "R", priority: "high", completed: true }) },
  { op: "replaceTask", status: 413, run: (c) => c("PUT", `${API}/tasks/x`, JSON.stringify({ title: "x".repeat(20_000) }), { "Content-Type": "application/json" }) },
  { op: "replaceTask", status: 415, run: (c) => c("PUT", `${API}/tasks/x`, "x", { "Content-Type": "text/plain" }) },
  { op: "updateTask", status: 200, needsTask: true, run: (c, id) => c("PATCH", `${API}/tasks/${id}`, { completed: true }) },
  { op: "updateTask", status: 400, run: (c) => c("PATCH", `${API}/tasks/x`, {}) },
  { op: "updateTask", status: 404, run: (c) => c("PATCH", `${API}/tasks/no-existe`, { completed: true }) },
  { op: "updateTask", status: 413, run: (c) => c("PATCH", `${API}/tasks/x`, JSON.stringify({ title: "x".repeat(20_000) }), { "Content-Type": "application/json" }) },
  { op: "updateTask", status: 415, run: (c) => c("PATCH", `${API}/tasks/x`, "x", { "Content-Type": "text/plain" }) },
  { op: "startTimer", status: 200, needsTask: true, run: (c, id) => c("POST", `${API}/tasks/${id}/timer/start`) },
  { op: "startTimer", status: 404, run: (c) => c("POST", `${API}/tasks/no-existe/timer/start`) },
  { op: "startTimer", status: 409, needsTask: true, run: async (c, id) => (await c("POST", `${API}/tasks/${id}/timer/start`), c("POST", `${API}/tasks/${id}/timer/start`)) },
  { op: "stopTimer", status: 200, needsTask: true, run: async (c, id) => (await c("POST", `${API}/tasks/${id}/timer/start`), c("POST", `${API}/tasks/${id}/timer/stop`)) },
  { op: "stopTimer", status: 404, run: (c) => c("POST", `${API}/tasks/no-existe/timer/stop`) },
  { op: "stopTimer", status: 409, needsTask: true, run: (c, id) => c("POST", `${API}/tasks/${id}/timer/stop`) },
  { op: "exportTasks", status: 200, run: (c) => c("GET", `${API}/tasks/export`) },
  { op: "exportTasks", status: 400, run: (c) => c("GET", `${API}/tasks/export?format=xml`) },
  { op: "importTasks", status: 201, run: (c) => c("POST", `${API}/tasks/import`, { tasks: [{ title: "Importada" }] }) },
  { op: "importTasks", status: 400, run: (c) => c("POST", `${API}/tasks/import`, { tasks: [] }) },
  { op: "importTasks", status: 413, run: (c) => c("POST", `${API}/tasks/import`, JSON.stringify({ tasks: [{ title: "x", description: "x".repeat(1_100_000) }] }), { "Content-Type": "application/json" }) },
  { op: "importTasks", status: 415, run: (c) => c("POST", `${API}/tasks/import`, "x", { "Content-Type": "text/plain" }) },
  { op: "getStats", status: 200, run: (c) => c("GET", `${API}/stats`) },
  { op: "getStats", status: 400, run: (c) => c("GET", `${API}/stats?priority=urgente`) },
  { op: "deleteTask", status: 204, needsTask: true, run: (c, id) => c("DELETE", `${API}/tasks/${id}`) },
  { op: "deleteTask", status: 404, run: (c) => c("DELETE", `${API}/tasks/999`) },
];

const operations = new Map();
for (const [path, item] of Object.entries(spec.paths)) for (const method of METHODS.filter((m) => item[m])) operations.set(item[method].operationId, { path, method, operation: item[method] });

test("contrato: cada operación documentada tiene al menos una prueba y cada código de estado probado está documentado", () => {
  for (const [id] of operations) assert.ok(PROBES.some((p) => p.op === id), `la operación ${id} no se prueba`);
  for (const probe of PROBES) {
    const documented = Object.keys(operations.get(probe.op)?.operation.responses ?? {});
    assert.ok(documented.includes(String(probe.status)), `${probe.op}: el estado ${probe.status} no está documentado`);
  }
});

test("contrato: la API real responde con el estado y la forma documentados en cada caso", async () => {
  const server = await startTestServer({ env: { RATE_LIMIT_MAX: "1000" } });
  try {
    for (const probe of PROBES) {
      const operation = operations.get(probe.op).operation;
      const id = probe.needsTask ? (await server.call("POST", `${API}/tasks`, { title: "Base" })).json.id : undefined;
      const res = await probe.run(server.call, id);
      assert.equal(res.status, probe.status, `${probe.op} ${probe.status}: respondió ${res.status} ${res.text.slice(0, 120)}`);
      const schema = documentedSchema(operation, probe.status);
      if (schema) assert.deepEqual(violations(schema, res.json), [], `${probe.op} ${probe.status}: el cuerpo no cumple el esquema documentado`);
      else assert.equal(res.text, "", `${probe.op} ${probe.status}: no debe traer cuerpo`);
    }
  } finally {
    await server.close();
  }
});

test("contrato: los códigos de error documentados son los que de verdad envía el servidor", async () => {
  const documentedCodes = spec.components.schemas.Error.properties.error.properties.code.description.match(/[A-Z_]{4,}/g);
  const sent = new Set();
  const server = await startTestServer({ env: { RATE_LIMIT_MAX: "1000" } });
  const limited = await startTestServer({ env: { RATE_LIMIT_MAX: "2" } });
  try {
    const call = server.call;
    for (const res of [
      await call("POST", `${API}/tasks`, {}),
      await call("POST", `${API}/tasks`, '{"x":', { "Content-Type": "application/json" }),
      await call("GET", `${API}/tasks/zzz`),
      await call("GET", `${API}/nada`),
      await call("PUT", `${API}/tasks`, {}),
      await call("POST", `${API}/tasks`, "x", { "Content-Type": "text/plain" }),
      await call("POST", `${API}/tasks`, JSON.stringify({ title: "x".repeat(20_000) }), { "Content-Type": "application/json" }),
      await call("GET", `${API}/tasks/%E0%A4%A`),
      await call("POST", `${API}/tasks/${(await call("POST", `${API}/tasks`, { title: "Cronómetro" })).json.id}/timer/stop`),
    ]) {
      if (res.json?.error) sent.add(res.json.error.code);
    }
    for (let i = 0; i < 3; i++) {
      const res = await limited.call("GET", `${API}/tasks`);
      if (res.json?.error) sent.add(res.json.error.code);
    }
  } finally {
    await server.close();
    await limited.close();
  }
  for (const code of sent) assert.ok(documentedCodes.includes(code), `el servidor envía ${code} y no está documentado`);
  // INTERNAL_ERROR (500) no se provoca aquí a propósito; está cubierto en api.test.js
  for (const code of documentedCodes.filter((c) => c !== "INTERNAL_ERROR")) assert.ok(sent.has(code), `${code} está documentado pero el servidor nunca lo envía`);
});

// --- Colección de Postman -------------------------------------------------------------------------------------

/** Aplana las carpetas de la colección en una lista de peticiones, en orden. */
function flatten(items) {
  return items.flatMap((item) => (item.item ? flatten(item.item) : [item]));
}

test("Postman: toda petición de la colección comprueba el código de estado", () => {
  const requests = flatten(collection.item);
  assert.ok(requests.length >= 25);
  for (const request of requests) {
    const script = request.event.flatMap((e) => e.script.exec).join("\n");
    assert.match(script, /pm\.response\.to\.have\.status\(\d{3}\)/, request.name);
  }
});

test("Postman: ejecutar la colección entera, EN ORDEN, contra el servidor real cumple todas sus comprobaciones", async () => {
  const server = await startTestServer({ env: { RATE_LIMIT_MAX: "1000" } });
  const variables = Object.fromEntries(collection.variable.map((v) => [v.key, v.value]));
  variables.baseUrl = `${server.baseUrl}${API}`;
  const fill = (/** @type {string} */ text) => text.replace(/\{\{(\w+)\}\}/g, (_m, name) => variables[name] ?? "");
  try {
    for (const request of flatten(collection.item)) {
      const script = request.event.flatMap((e) => e.script.exec).join("\n");
      const url = fill(request.request.url.raw);
      const headers = Object.fromEntries((request.request.header ?? []).map((h) => [h.key, h.value]));
      const body = request.request.body?.raw;
      const res = await fetch(url, { method: request.request.method, headers, body });
      const text = await res.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        /* no es JSON */
      }

      const expectedStatus = Number(script.match(/pm\.response\.to\.have\.status\((\d{3})\)/)[1]);
      assert.equal(res.status, expectedStatus, `${request.name}: se esperaba ${expectedStatus} y respondió ${res.status} (${text.slice(0, 100)})`);

      const expectedCode = script.match(/\.error\.code\)\.to\.eql\("([A-Z_]+)"\)/)?.[1];
      if (expectedCode) assert.equal(json?.error?.code, expectedCode, `${request.name}: código de error`);

      const allow = script.match(/get\("Allow"\)\)\.to\.eql\("([^"]+)"\)/)?.[1];
      if (allow) assert.equal(res.headers.get("allow"), allow, `${request.name}: cabecera Allow`);

      // Variables que la propia colección guarda para las siguientes peticiones
      for (const [, name, field] of script.matchAll(/pm\.collectionVariables\.set\("(\w+)", pm\.response\.json\(\)\.(\w+)\)/g)) variables[name] = json[field];
    }
    assert.match(variables.taskId, /^[0-9a-f-]{36}$/, "el flujo feliz debía guardar el id de la tarea");
  } finally {
    await server.close();
  }
});

test("Postman: el entorno de ejemplo define las mismas variables que la colección", () => {
  const environment = JSON.parse(readFileSync("docs/api/TaskFlow.postman_environment.json", "utf8"));
  assert.deepEqual(environment.values.map((v) => v.key).sort(), collection.variable.map((v) => v.key).sort());
});
