// Capa de red del cliente: cada escenario (éxito, 4xx, 5xx, sin conexión, tiempo agotado) se prueba con un fetch simulado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ApiError, DEFAULT_BASE_URL, DEFAULT_TIMEOUT_MS, createApiClient } from "../../public/js/api/client.js";

/** Respuesta simulada. */
const reply = (status, body, { rawBody } = {}) =>
  new Response(status === 204 ? null : (rawBody ?? JSON.stringify(body)), { status, headers: { "Content-Type": "application/json" } });

/** Cliente con un fetch que registra las llamadas y devuelve lo que se le indique. */
function setup(handler, options = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    return handler(url, init, calls.length);
  };
  return { api: createApiClient({ fetch, ...options }), calls };
}

const task = { id: "1", title: "A", completed: false, priority: "low", createdAt: 1 };

test("valores por defecto", () => {
  assert.equal(DEFAULT_BASE_URL, "/api/v1");
  assert.equal(DEFAULT_TIMEOUT_MS, 8000);
});

test("listTasks: GET /tasks, pide JSON y devuelve el array", async () => {
  const { api, calls } = setup(() => reply(200, [task]));
  assert.deepEqual(await api.listTasks(), [task]);
  assert.equal(calls[0].url, "/api/v1/tasks");
  assert.equal(calls[0].init.method, "GET");
  assert.deepEqual(calls[0].init.headers, { Accept: "application/json" });
  assert.equal(calls[0].init.body, undefined);
});

test("createTask: POST con cuerpo JSON y Content-Type", async () => {
  const { api, calls } = setup(() => reply(201, task));
  assert.deepEqual(await api.createTask({ title: "A", priority: "low" }), task);
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].url, "/api/v1/tasks");
  assert.deepEqual(calls[0].init.headers, { Accept: "application/json", "Content-Type": "application/json" });
  assert.equal(calls[0].init.body, '{"title":"A","priority":"low"}');
});

test("updateTask: PATCH al recurso, con el id codificado", async () => {
  const { api, calls } = setup(() => reply(200, task));
  await api.updateTask("a b/c?", { completed: true });
  assert.equal(calls[0].init.method, "PATCH");
  assert.equal(calls[0].url, "/api/v1/tasks/a%20b%2Fc%3F", "un id raro no puede escapar de la ruta");
  assert.equal(calls[0].init.body, '{"completed":true}');
});

test("deleteTask: DELETE y un 204 sin cuerpo se acepta", async () => {
  const { api, calls } = setup(() => reply(204));
  assert.equal(await api.deleteTask("x"), undefined);
  assert.equal(calls[0].init.method, "DELETE");
  assert.equal(calls[0].url, "/api/v1/tasks/x");
});

test("clearCompleted: DELETE sobre la colección con ?completed=true", async () => {
  const { api, calls } = setup(() => reply(204));
  await api.clearCompleted();
  assert.equal(calls[0].init.method, "DELETE");
  assert.equal(calls[0].url, "/api/v1/tasks?completed=true");
});

test("la URL base se puede cambiar y se normaliza la barra final", async () => {
  const { api, calls } = setup(() => reply(200, []), { baseUrl: "http://localhost:3000/api/v1///" });
  await api.listTasks();
  assert.equal(calls[0].url, "http://localhost:3000/api/v1/tasks");
});

test("un 4xx muestra el mensaje del servidor y conserva código, estado y detalles", async () => {
  const body = { error: { code: "VALIDATION_ERROR", message: "Los datos enviados no son válidos.", details: [{ field: "title", message: "vacío" }] } };
  const { api } = setup(() => reply(400, body));
  await assert.rejects(api.createTask({ title: "", priority: "low" }), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 400);
    assert.equal(error.code, "VALIDATION_ERROR");
    assert.equal(error.message, "Los datos enviados no son válidos.");
    assert.deepEqual(error.details, [{ field: "title", message: "vacío" }]);
    assert.equal(error.retryable, false, "reintentar lo mismo no lo arregla");
    return true;
  });
});

test("un 404 es un ApiError con código NOT_FOUND", async () => {
  const { api } = setup(() => reply(404, { error: { code: "NOT_FOUND", message: "El recurso solicitado no existe." } }));
  await assert.rejects(api.deleteTask("x"), { status: 404, code: "NOT_FOUND" });
});

test("un 5xx NUNCA muestra al usuario el texto que envíe el servidor (puede ser técnico)", async () => {
  const { api } = setup(() => reply(500, { error: { code: "INTERNAL_ERROR", message: "TypeError: x is not a function at db.js:42" } }));
  await assert.rejects(api.listTasks(), (error) => {
    assert.equal(error.status, 500);
    assert.ok(!error.message.includes("TypeError") && !error.message.includes("db.js"));
    assert.match(error.message, /problema/);
    assert.equal(error.retryable, true);
    return true;
  });
});

test("un 429 pide esperar y es reintentable", async () => {
  const { api } = setup(() => reply(429, { error: { code: "RATE_LIMITED", message: "x" } }));
  await assert.rejects(api.listTasks(), (error) => {
    assert.equal(error.status, 429);
    assert.match(error.message, /Espera un momento/);
    assert.equal(error.retryable, true);
    return true;
  });
});

test("un error sin cuerpo JSON (por ejemplo, la página de error de un proxy) se trata con un mensaje genérico", async () => {
  const { api } = setup(() => new Response("<html>Bad Gateway</html>", { status: 502 }));
  await assert.rejects(api.listTasks(), (error) => {
    assert.equal(error.status, 502);
    assert.equal(error.code, "HTTP_ERROR");
    assert.ok(!error.message.includes("<html>"));
    return true;
  });
  const { api: api4 } = setup(() => new Response("nada", { status: 418 }));
  await assert.rejects(api4.listTasks(), { status: 418, message: "No se pudo completar la operación." });
});

test("sin conexión: ApiError de estado 0 y reintentable", async () => {
  const { api } = setup(() => {
    throw new TypeError("fetch failed");
  });
  await assert.rejects(api.listTasks(), (error) => {
    assert.equal(error.status, 0);
    assert.equal(error.code, "NETWORK_ERROR");
    assert.match(error.message, /No se pudo conectar/);
    assert.equal(error.retryable, true);
    return true;
  });
});

test("tiempo agotado: se aborta la petición y se informa con un mensaje claro", async () => {
  const { api } = setup(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => reject(Object.assign(new Error("abort"), { name: "AbortError" })));
      }),
    { timeoutMs: 30 },
  );
  const started = Date.now();
  await assert.rejects(api.listTasks(), { status: 0, code: "TIMEOUT" });
  assert.ok(Date.now() - started < 1000);
});

test("una respuesta correcta con un cuerpo que no es JSON se rechaza", async () => {
  const { api } = setup(() => new Response("esto no es json", { status: 200 }));
  await assert.rejects(api.createTask({ title: "A", priority: "low" }), { code: "INVALID_RESPONSE" });
});

test("listTasks rechaza una respuesta que no es un array", async () => {
  for (const body of [{ tasks: [] }, "texto", 42, null]) {
    const { api } = setup(() => reply(200, body));
    await assert.rejects(api.listTasks(), { code: "INVALID_RESPONSE" }, JSON.stringify(body));
  }
});

test("se envía una señal de cancelación en cada petición", async () => {
  const { api, calls } = setup(() => reply(200, []));
  await api.listTasks();
  assert.ok(calls[0].init.signal instanceof AbortSignal);
});

test("ApiError.retryable: solo para fallos temporales", () => {
  const make = (status) => new ApiError("x", { status, code: "X" });
  for (const status of [0, 429, 500, 502, 503]) assert.equal(make(status).retryable, true, String(status));
  for (const status of [400, 401, 403, 404, 409, 413, 415]) assert.equal(make(status).retryable, false, String(status));
});

test("ApiError es un Error con nombre y detalles por defecto", () => {
  const error = new ApiError("msg", { status: 400, code: "C" });
  assert.ok(error instanceof Error);
  assert.equal(error.name, "ApiError");
  assert.deepEqual(error.details, []);
});

test("usa globalThis.fetch por defecto (sin inyección)", async () => {
  const original = globalThis.fetch;
  let used = false;
  globalThis.fetch = async () => ((used = true), reply(200, []));
  try {
    assert.deepEqual(await createApiClient().listTasks(), []);
    assert.ok(used);
  } finally {
    globalThis.fetch = original;
  }
});
