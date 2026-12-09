// Pruebas de integración de la API REST: servidor real, puerto libre y peticiones HTTP de verdad.
// Cubren los caminos felices y los errores intencionados (el equivalente automatizado de la colección de Postman).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createTaskService } from "../../server/src/services/task.service.js";
import { rawGet, startTestServer, UUID } from "./harness.mjs";

const API = "/api/v1";
const JSON_HEADERS = { "Content-Type": "application/json" };

/** Ejecuta un test con un servidor propio y lo apaga siempre. @param {Parameters<typeof startTestServer>[0]} options @param {(s: Awaited<ReturnType<typeof startTestServer>>) => Promise<void>} fn */
async function withServer(options, fn) {
  const server = await startTestServer(options);
  try {
    await fn(server);
  } finally {
    await server.close();
  }
}

// --- POST /tasks -------------------------------------------------------------------------------------------

test("POST crea la tarea: 201, cabecera Location y cuerpo completo", async () => {
  await withServer({}, async ({ call }) => {
    const res = await call("POST", `${API}/tasks`, { title: "  Comprar   pan ", priority: "high" });
    assert.equal(res.status, 201);
    assert.match(res.json.id, UUID);
    assert.equal(res.json.title, "Comprar pan", "el título se normaliza");
    assert.equal(res.json.priority, "high");
    assert.equal(res.json.completed, false);
    assert.equal(typeof res.json.createdAt, "number");
    assert.equal(res.headers.get("location"), `${API}/tasks/${res.json.id}`);
    assert.match(res.headers.get("content-type") ?? "", /application\/json/);
  });
});

test("POST sin prioridad usa medium", async () => {
  await withServer({}, async ({ call }) => {
    const res = await call("POST", `${API}/tasks`, { title: "X" });
    assert.equal(res.status, 201);
    assert.equal(res.json.priority, "medium");
  });
});

test("POST no es idempotente: repetirlo crea tareas distintas", async () => {
  await withServer({}, async ({ call }) => {
    const a = await call("POST", `${API}/tasks`, { title: "Igual" });
    const b = await call("POST", `${API}/tasks`, { title: "Igual" });
    assert.notEqual(a.json.id, b.json.id);
    assert.equal((await call("GET", `${API}/tasks`)).json.length, 2);
  });
});

test("POST sin título -> 400 con el detalle del campo (error intencionado del enunciado)", async () => {
  await withServer({}, async ({ call }) => {
    const res = await call("POST", `${API}/tasks`, {});
    assert.equal(res.status, 400);
    assert.equal(res.json.error.code, "VALIDATION_ERROR");
    assert.deepEqual(res.json.error.details.map((d) => d.field), ["title"]);
    assert.equal((await call("GET", `${API}/tasks`)).json.length, 0, "no se creó nada");
  });
});

test("POST sin cuerpo y con Content-Length 0 -> 400, no 500", async () => {
  await withServer({}, async ({ call }) => {
    const res = await call("POST", `${API}/tasks`, undefined, JSON_HEADERS);
    assert.equal(res.status, 400);
    assert.equal(res.json.error.code, "VALIDATION_ERROR");
  });
});

test("POST con datos inválidos -> 400 en cada caso", async () => {
  await withServer({}, async ({ call }) => {
    const cases = [
      { title: "" },
      { title: "   " },
      { title: 42 },
      { title: null },
      { title: "a".repeat(121) },
      { title: "X", priority: "extrema" },
      { title: "X", priority: 5 },
      { title: "X", id: "forzado" },
      { title: "X", completed: true },
      { title: "X", createdAt: 1 },
      ["no", "es", "objeto"],
      null,
    ];
    for (const body of cases) {
      const res = await call("POST", `${API}/tasks`, JSON.stringify(body), JSON_HEADERS);
      assert.equal(res.status, 400, JSON.stringify(body));
      // `null` y otros valores que no son objeto ni array los rechaza ya el analizador estricto de JSON (INVALID_JSON)
      assert.ok(["VALIDATION_ERROR", "INVALID_JSON"].includes(res.json.error.code), JSON.stringify(body));
    }
    assert.equal((await call("GET", `${API}/tasks`)).json.length, 0);
  });
});

test("POST acepta exactamente 120 caracteres", async () => {
  await withServer({}, async ({ call }) => {
    assert.equal((await call("POST", `${API}/tasks`, { title: "a".repeat(120) })).status, 201);
  });
});

test("POST con JSON mal formado -> 400 INVALID_JSON y el servidor sigue vivo", async () => {
  await withServer({}, async ({ call }) => {
    const res = await call("POST", `${API}/tasks`, '{"title": ', JSON_HEADERS);
    assert.equal(res.status, 400);
    assert.equal(res.json.error.code, "INVALID_JSON");
    assert.equal((await call("GET", `${API}/health`)).status, 200);
  });
});

test("POST con cuerpo demasiado grande -> 413", async () => {
  await withServer({}, async ({ call }) => {
    const res = await call("POST", `${API}/tasks`, JSON.stringify({ title: "x".repeat(20_000) }), JSON_HEADERS);
    assert.equal(res.status, 413);
    assert.equal(res.json.error.code, "PAYLOAD_TOO_LARGE");
  });
});

test("POST con otro Content-Type -> 415 (en vez de un engañoso 'falta el título')", async () => {
  await withServer({}, async ({ call }) => {
    const res = await call("POST", `${API}/tasks`, "title=hola", { "Content-Type": "application/x-www-form-urlencoded" });
    assert.equal(res.status, 415);
    assert.equal(res.json.error.code, "UNSUPPORTED_MEDIA_TYPE");
    const text = await call("POST", `${API}/tasks`, '{"title":"x"}', { "Content-Type": "text/plain" });
    assert.equal(text.status, 415);
  });
});

test("un intento de contaminar el prototipo se rechaza y no tiene efecto", async () => {
  await withServer({}, async ({ call }) => {
    const res = await call("POST", `${API}/tasks`, '{"title":"X","__proto__":{"admin":true},"constructor":{"prototype":{"admin":true}}}', JSON_HEADERS);
    assert.equal(res.status, 400);
    assert.equal(/** @type {any} */ ({}).admin, undefined);
    const ok = await call("POST", `${API}/tasks`, { title: "Normal" });
    assert.equal(/** @type {any} */ (ok.json).admin, undefined);
  });
});

test("el texto del usuario se guarda tal cual, sin interpretarlo (la salida segura es cosa del cliente)", async () => {
  await withServer({}, async ({ call }) => {
    const xss = '<img src=x onerror="alert(1)">';
    const res = await call("POST", `${API}/tasks`, { title: xss });
    assert.equal(res.status, 201);
    assert.equal(res.json.title, xss);
    assert.match(res.headers.get("content-type") ?? "", /application\/json/, "se sirve como JSON, nunca como HTML");
    assert.equal(res.headers.get("x-content-type-options"), null, "(sin cabeceras de seguridad inyectadas en este arnés)");
  });
});

// --- GET /tasks y GET /tasks/:id ---------------------------------------------------------------------------

test("GET /tasks devuelve una lista vacía al empezar y la más reciente primero después", async () => {
  await withServer({}, async ({ call }) => {
    const empty = await call("GET", `${API}/tasks`);
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.json, []);
    for (const title of ["A", "B", "C"]) await call("POST", `${API}/tasks`, { title });
    assert.deepEqual((await call("GET", `${API}/tasks`)).json.map((t) => t.title), ["C", "B", "A"]);
  });
});

test("GET /tasks es seguro e idempotente: repetirlo no cambia nada", async () => {
  await withServer({}, async ({ call }) => {
    await call("POST", `${API}/tasks`, { title: "A" });
    const first = await call("GET", `${API}/tasks`);
    const second = await call("GET", `${API}/tasks`);
    assert.deepEqual(second.json, first.json);
  });
});

test("GET /tasks/:id devuelve la tarea, y 404 si no existe", async () => {
  await withServer({}, async ({ call }) => {
    const created = (await call("POST", `${API}/tasks`, { title: "Buscada" })).json;
    const found = await call("GET", `${API}/tasks/${created.id}`);
    assert.equal(found.status, 200);
    assert.deepEqual(found.json, created);
    const missing = await call("GET", `${API}/tasks/no-existe`);
    assert.equal(missing.status, 404);
    assert.equal(missing.json.error.code, "NOT_FOUND");
  });
});

// --- PUT /tasks/:id ----------------------------------------------------------------------------------------

test("PUT reemplaza por completo y es idempotente", async () => {
  await withServer({}, async ({ call }) => {
    const { id, createdAt } = (await call("POST", `${API}/tasks`, { title: "Vieja", priority: "low" })).json;
    const body = { title: " Nueva  tarea ", priority: "high", completed: true };
    const first = await call("PUT", `${API}/tasks/${id}`, body);
    assert.equal(first.status, 200);
    assert.equal(first.json.id, id);
    assert.equal(first.json.createdAt, createdAt);
    assert.deepEqual([first.json.title, first.json.priority, first.json.completed, first.json.status], ["Nueva tarea", "high", true, "done"]);
    const second = await call("PUT", `${API}/tasks/${id}`, body);
    assert.deepEqual(second.json, first.json, "idempotente");
    assert.equal((await call("GET", `${API}/tasks`)).json.length, 1);
  });
});

test("PUT con campos que faltan -> 400 (un reemplazo no adivina lo omitido)", async () => {
  await withServer({}, async ({ call }) => {
    const { id } = (await call("POST", `${API}/tasks`, { title: "A" })).json;
    for (const missing of ["title", "priority", "completed"]) {
      const body = { title: "B", priority: "low", completed: false };
      delete body[missing];
      const res = await call("PUT", `${API}/tasks/${id}`, body);
      assert.equal(res.status, 400, `falta ${missing}`);
      assert.deepEqual(res.json.error.details.map((d) => d.field), [missing]);
    }
    assert.equal((await call("GET", `${API}/tasks/${id}`)).json.title, "A", "no se modificó");
  });
});

test("PUT sobre un id inexistente -> 404 (no crea el recurso)", async () => {
  await withServer({}, async ({ call }) => {
    const res = await call("PUT", `${API}/tasks/fantasma`, { title: "X", priority: "low", completed: false });
    assert.equal(res.status, 404);
    assert.deepEqual((await call("GET", `${API}/tasks`)).json, []);
  });
});

// --- PATCH /tasks/:id --------------------------------------------------------------------------------------

test("PATCH cambia solo lo enviado (marcar completada sin tocar el título)", async () => {
  await withServer({}, async ({ call }) => {
    const created = (await call("POST", `${API}/tasks`, { title: "Estudiar", priority: "high" })).json;
    const res = await call("PATCH", `${API}/tasks/${created.id}`, { completed: true });
    assert.equal(res.status, 200);
    assert.deepEqual({ ...res.json, completedAt: null, status: "todo" }, { ...created, completed: true });
    assert.equal(res.json.status, "done");
    assert.equal(typeof res.json.completedAt, "number");
    const back = await call("PATCH", `${API}/tasks/${created.id}`, { completed: false });
    assert.equal(back.json.completed, false);
    assert.equal((await call("PATCH", `${API}/tasks/${created.id}`, { title: "Otro" })).json.priority, "high");
  });
});

test("PATCH con cuerpo vacío, valores inválidos o campos ajenos -> 400", async () => {
  await withServer({}, async ({ call }) => {
    const { id } = (await call("POST", `${API}/tasks`, { title: "A" })).json;
    for (const body of [{}, { title: "" }, { priority: "x" }, { completed: "si" }, { id: "otro" }, { createdAt: 5 }, { completed: true, extra: 1 }]) {
      const res = await call("PATCH", `${API}/tasks/${id}`, body);
      assert.equal(res.status, 400, JSON.stringify(body));
    }
    const intact = (await call("GET", `${API}/tasks/${id}`)).json;
    assert.equal(intact.title, "A");
    assert.equal(intact.completed, false);
  });
});

test("PATCH sobre un id inexistente -> 404", async () => {
  await withServer({}, async ({ call }) => {
    assert.equal((await call("PATCH", `${API}/tasks/zzz`, { completed: true })).status, 404);
  });
});

// --- DELETE ------------------------------------------------------------------------------------------------

test("DELETE responde 204 sin cuerpo y la tarea desaparece", async () => {
  await withServer({}, async ({ call }) => {
    const { id } = (await call("POST", `${API}/tasks`, { title: "Borrar" })).json;
    const res = await call("DELETE", `${API}/tasks/${id}`);
    assert.equal(res.status, 204);
    assert.equal(res.text, "");
    assert.equal((await call("GET", `${API}/tasks/${id}`)).status, 404);
    assert.deepEqual((await call("GET", `${API}/tasks`)).json, []);
  });
});

test("DELETE de una tarea que no existe -> 404 (error intencionado del enunciado), también la segunda vez", async () => {
  await withServer({}, async ({ call }) => {
    const missing = await call("DELETE", `${API}/tasks/999`);
    assert.equal(missing.status, 404);
    assert.equal(missing.json.error.code, "NOT_FOUND");
    const { id } = (await call("POST", `${API}/tasks`, { title: "X" })).json;
    assert.equal((await call("DELETE", `${API}/tasks/${id}`)).status, 204);
    assert.equal((await call("DELETE", `${API}/tasks/${id}`)).status, 404, "el segundo borrado ya no encuentra nada");
  });
});

test("DELETE ?completed=true borra solo las completadas", async () => {
  await withServer({}, async ({ call }) => {
    const a = (await call("POST", `${API}/tasks`, { title: "A" })).json;
    await call("POST", `${API}/tasks`, { title: "B" });
    const c = (await call("POST", `${API}/tasks`, { title: "C" })).json;
    await call("PATCH", `${API}/tasks/${a.id}`, { completed: true });
    await call("PATCH", `${API}/tasks/${c.id}`, { completed: true });
    const res = await call("DELETE", `${API}/tasks?completed=true`);
    assert.equal(res.status, 204);
    assert.deepEqual((await call("GET", `${API}/tasks`)).json.map((t) => t.title), ["B"]);
  });
});

test("DELETE sobre la colección SIN ?completed=true -> 400 y no borra nada", async () => {
  await withServer({}, async ({ call }) => {
    await call("POST", `${API}/tasks`, { title: "A" });
    for (const query of ["", "?completed=false", "?completed=1", "?all=true"]) {
      const res = await call("DELETE", `${API}/tasks${query}`);
      assert.equal(res.status, 400, query);
    }
    assert.equal((await call("GET", `${API}/tasks`)).json.length, 1);
  });
});

test("los ids raros se tratan como 'no existe', sin errores ni 500", async () => {
  await withServer({}, async ({ call }) => {
    for (const id of ["0", "-1", "abc", "%20", "a%2Fb", "%00", "%E0%A4%A", "x".repeat(500), "'; DROP TABLE tasks;--", "__proto__", "constructor"]) {
      const res = await call("GET", `${API}/tasks/${id}`);
      assert.ok([404, 400].includes(res.status), `${id} -> ${res.status}`);
      assert.notEqual(res.status, 500, id);
    }
  });
});

test("una URL mal codificada -> 400 (error del cliente), nunca 500", async () => {
  await withServer({}, async ({ call, memory }) => {
    for (const path of [`${API}/tasks/%E0%A4%A`, `${API}/tasks/%`, `${API}/tasks/%zz`]) {
      const res = await call("GET", path);
      assert.equal(res.status, 400, path);
      assert.equal(res.json.error.code, "BAD_REQUEST", path);
    }
    assert.equal(memory.errors().length, 0, "un error del cliente no es un error del servidor: no debe registrarse como tal");
  });
});

// --- Métodos y rutas ---------------------------------------------------------------------------------------

test("un verbo no permitido -> 405 con la cabecera Allow", async () => {
  await withServer({}, async ({ call }) => {
    const onCollection = await call("PUT", `${API}/tasks`, { title: "X" });
    assert.equal(onCollection.status, 405);
    assert.equal(onCollection.headers.get("allow"), "GET, POST, DELETE");
    const { id } = (await call("POST", `${API}/tasks`, { title: "X" })).json;
    const onItem = await call("POST", `${API}/tasks/${id}`, { title: "Y" });
    assert.equal(onItem.status, 405);
    assert.equal(onItem.headers.get("allow"), "GET, PUT, PATCH, DELETE");
  });
});

test("rutas inexistentes bajo /api -> 404 en JSON (cualquier versión)", async () => {
  await withServer({}, async ({ call }) => {
    for (const path of [`${API}/nada`, `${API}/tasks/1/subtareas`, "/api/v2/tasks", "/api", "/api/"]) {
      const res = await call("GET", path);
      assert.equal(res.status, 404, path);
      assert.equal(res.json.error.code, "ROUTE_NOT_FOUND", path);
    }
  });
});

test("las respuestas de la API nunca se guardan en caché", async () => {
  await withServer({}, async ({ call }) => {
    assert.equal((await call("GET", `${API}/tasks`)).headers.get("cache-control"), "no-store");
  });
});

test("no se anuncia la tecnología del servidor (X-Powered-By)", async () => {
  await withServer({}, async ({ call }) => {
    assert.equal((await call("GET", `${API}/health`)).headers.get("x-powered-by"), null);
  });
});

// --- Salud -------------------------------------------------------------------------------------------------

test("/health y /ready responden 200", async () => {
  await withServer({}, async ({ call }) => {
    const health = await call("GET", `${API}/health`);
    assert.equal(health.status, 200);
    assert.equal(health.json.status, "ok");
    assert.match(health.json.version, /^\d+\.\d+\.\d+$/);
    assert.equal(typeof health.json.uptimeSeconds, "number");
    assert.equal(health.json.storage, "memory", "sin DATABASE_URL se declara que los datos viven en memoria");
    const ready = await call("GET", `${API}/ready`);
    assert.equal(ready.status, 200);
    assert.deepEqual(ready.json, { status: "ready" });
  });
});

test("al apagar, /ready pasa a 503 (el balanceador deja de enviar tráfico) mientras /health sigue vivo", async () => {
  const server = await startTestServer();
  server.app.locals.state.shuttingDown = true;
  try {
    const ready = await server.call("GET", `${API}/ready`);
    assert.equal(ready.status, 503);
    assert.deepEqual(ready.json, { status: "shutting_down" });
    assert.equal((await server.call("GET", `${API}/health`)).status, 200);
  } finally {
    await server.close();
  }
});

// --- CORS --------------------------------------------------------------------------------------------------

test("sin CORS_ORIGIN no se envían cabeceras CORS (solo mismo origen)", async () => {
  await withServer({}, async ({ call }) => {
    const res = await call("GET", `${API}/tasks`, undefined, { Origin: "http://otra-web.example" });
    assert.equal(res.headers.get("access-control-allow-origin"), null);
  });
});

test("CORS: un origen autorizado recibe Access-Control-Allow-Origin y uno no autorizado no", async () => {
  await withServer({ env: { CORS_ORIGIN: "http://localhost:5173,https://taskflow.example.com" } }, async ({ call }) => {
    const allowed = await call("GET", `${API}/tasks`, undefined, { Origin: "http://localhost:5173" });
    assert.equal(allowed.headers.get("access-control-allow-origin"), "http://localhost:5173");
    assert.match(allowed.headers.get("vary") ?? "", /Origin/i);
    assert.match(allowed.headers.get("access-control-expose-headers") ?? "", /X-Request-Id/);
    const second = await call("GET", `${API}/tasks`, undefined, { Origin: "https://taskflow.example.com" });
    assert.equal(second.headers.get("access-control-allow-origin"), "https://taskflow.example.com");
    const denied = await call("GET", `${API}/tasks`, undefined, { Origin: "http://malicioso.example" });
    assert.equal(denied.status, 200, "el servidor responde; es el NAVEGADOR quien bloquea sin la cabecera");
    assert.equal(denied.headers.get("access-control-allow-origin"), null);
    const nullOrigin = await call("GET", `${API}/tasks`, undefined, { Origin: "null" });
    assert.equal(nullOrigin.headers.get("access-control-allow-origin"), null);
  });
});

test("CORS: la petición de verificación previa (OPTIONS) de PATCH y DELETE se aprueba solo para orígenes autorizados", async () => {
  await withServer({ env: { CORS_ORIGIN: "http://localhost:5173" } }, async ({ call }) => {
    const ok = await call("OPTIONS", `${API}/tasks/abc`, undefined, {
      Origin: "http://localhost:5173",
      "Access-Control-Request-Method": "PATCH",
      "Access-Control-Request-Headers": "content-type",
    });
    assert.equal(ok.status, 204);
    assert.equal(ok.headers.get("access-control-allow-origin"), "http://localhost:5173");
    assert.match(ok.headers.get("access-control-allow-methods") ?? "", /PATCH/);
    assert.match(ok.headers.get("access-control-allow-methods") ?? "", /DELETE/);
    assert.match(ok.headers.get("access-control-allow-headers") ?? "", /content-type/i);
    assert.equal(ok.headers.get("access-control-max-age"), "600");
    const bad = await call("OPTIONS", `${API}/tasks/abc`, undefined, { Origin: "http://malicioso.example", "Access-Control-Request-Method": "DELETE" });
    assert.equal(bad.headers.get("access-control-allow-origin"), null);
  });
});

// --- Límite de peticiones ----------------------------------------------------------------------------------

test("el límite de peticiones devuelve 429 con Retry-After, y /health queda exento", async () => {
  await withServer({ env: { RATE_LIMIT_MAX: "3", RATE_LIMIT_WINDOW_MS: "60000" } }, async ({ call }) => {
    for (let i = 0; i < 3; i++) assert.equal((await call("GET", `${API}/tasks`)).status, 200);
    const limited = await call("GET", `${API}/tasks`);
    assert.equal(limited.status, 429);
    assert.equal(limited.json.error.code, "RATE_LIMITED");
    assert.ok(Number(limited.headers.get("retry-after")) > 0);
    assert.equal(limited.headers.get("ratelimit-limit"), "3");
    assert.equal(limited.headers.get("ratelimit-remaining"), "0");
    assert.equal((await call("GET", `${API}/health`)).status, 200, "los sondeos de salud no se limitan");
    assert.equal((await call("GET", `${API}/ready`)).status, 200);
  });
});

test("cada respuesta de la API informa del límite restante", async () => {
  await withServer({ env: { RATE_LIMIT_MAX: "10" } }, async ({ call }) => {
    const res = await call("GET", `${API}/tasks`);
    assert.equal(res.headers.get("ratelimit-limit"), "10");
    assert.equal(res.headers.get("ratelimit-remaining"), "9");
  });
});

// --- Trazabilidad y seguridad ------------------------------------------------------------------------------

test("cada respuesta lleva X-Request-Id; si el cliente envía uno seguro se respeta, y uno peligroso se sustituye", async () => {
  await withServer({}, async ({ call }) => {
    const generated = await call("GET", `${API}/health`);
    assert.match(generated.headers.get("x-request-id") ?? "", UUID);
    const kept = await call("GET", `${API}/health`, undefined, { "X-Request-Id": "traza-cliente-42" });
    assert.equal(kept.headers.get("x-request-id"), "traza-cliente-42");
    const replaced = await call("GET", `${API}/health`, undefined, { "X-Request-Id": "<script>alert(1)</script>" });
    assert.match(replaced.headers.get("x-request-id") ?? "", UUID);
  });
});

test("el log de peticiones incluye el requestId y el estado real", async () => {
  await withServer({}, async ({ call, memory }) => {
    const res = await call("POST", `${API}/tasks`, {});
    const id = res.headers.get("x-request-id");
    const line = memory.lines().find((l) => l.msg === "request" && l.requestId === id);
    assert.ok(line, "debe existir la línea de esa petición");
    assert.equal(line.status, 400);
    assert.equal(line.level, "warn");
    assert.equal(line.method, "POST");
    assert.equal(line.url, `${API}/tasks`);
    assert.equal(typeof line.durationMs, "number");
  });
});

test("el log NO contiene el cuerpo de las peticiones (podría traer datos personales)", async () => {
  await withServer({}, async ({ call, memory }) => {
    await call("POST", `${API}/tasks`, { title: "dato-personal-secreto-123" });
    assert.ok(!JSON.stringify(memory.lines()).includes("dato-personal-secreto-123"));
  });
});

test("se aplican las cabeceras de seguridad recibidas a la API y a los errores", async () => {
  const headers = { "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'self'" };
  await withServer({ securityHeaders: headers }, async ({ call }) => {
    for (const res of [await call("GET", `${API}/tasks`), await call("POST", `${API}/tasks`, {}), await call("GET", `${API}/nada`), await call("DELETE", `${API}/tasks/x`)]) {
      assert.equal(res.headers.get("x-frame-options"), "DENY");
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
      assert.equal(res.headers.get("content-security-policy"), "default-src 'self'");
    }
  });
});

// --- Robustez ----------------------------------------------------------------------------------------------

test("un fallo inesperado -> 500 con mensaje genérico, la traza solo en el log, y el servidor sigue vivo", async () => {
  const service = createTaskService();
  service.obtenerTodas = () => {
    throw new Error("ECONNREFUSED postgres://admin:S3CRET@db.interno:5432/tasks");
  };
  await withServer({ taskService: service }, async ({ call, memory }) => {
    const res = await call("GET", `${API}/tasks`);
    assert.equal(res.status, 500);
    assert.deepEqual(res.json, { error: { code: "INTERNAL_ERROR", message: "Error interno del servidor" } });
    assert.ok(!res.text.includes("S3CRET") && !res.text.includes("postgres") && !res.text.includes("stack"), "no se filtra ningún detalle técnico");
    const logged = memory.errors().find((l) => l.msg === "unhandled_error");
    assert.ok(logged, "el error debe quedar registrado en stderr");
    assert.match(logged.err.message, /S3CRET/);
    assert.equal(logged.requestId, res.headers.get("x-request-id"));
    // El servidor NO se cae: otras rutas siguen funcionando
    assert.equal((await call("POST", `${API}/tasks`, { title: "Sigo vivo" })).status, 201);
    assert.equal((await call("GET", `${API}/health`)).status, 200);
  });
});

test("50 peticiones simultáneas crean 50 tareas con ids únicos", async () => {
  await withServer({ env: { RATE_LIMIT_MAX: "1000" } }, async ({ call }) => {
    const results = await Promise.all(Array.from({ length: 50 }, (_, i) => call("POST", `${API}/tasks`, { title: `Tarea ${i}` })));
    assert.ok(results.every((r) => r.status === 201));
    assert.equal(new Set(results.map((r) => r.json.id)).size, 50);
    assert.equal((await call("GET", `${API}/tasks`)).json.length, 50);
  });
});

test("el ciclo completo: crear, completar, editar y borrar", async () => {
  await withServer({}, async ({ call }) => {
    const { id } = (await call("POST", `${API}/tasks`, { title: "Ciclo" })).json;
    assert.equal((await call("PATCH", `${API}/tasks/${id}`, { completed: true })).json.completed, true);
    assert.equal((await call("PATCH", `${API}/tasks/${id}`, { title: "Ciclo editado", priority: "low" })).json.title, "Ciclo editado");
    assert.equal((await call("DELETE", `${API}/tasks?completed=true`)).status, 204);
    assert.equal((await call("GET", `${API}/tasks/${id}`)).status, 404);
  });
});

// --- Frontend estático -------------------------------------------------------------------------------------

test("con SERVE_FRONTEND=true se sirve public/ y NO se exponen archivos fuera de esa carpeta", async () => {
  await withServer({ env: { SERVE_FRONTEND: "true" } }, async ({ call, baseUrl }) => {
    const home = await call("GET", "/");
    assert.equal(home.status, 200);
    assert.match(home.text, /<title>TaskFlow/);
    assert.equal((await call("GET", "/js/main.js")).status, 200);
    for (const path of ["/.env", "/server/.env", "/package.json", "/server/src/index.js", "/vercel.json", "/no-existe.html", "/.git/config"]) {
      assert.equal((await call("GET", path)).status, 404, path);
    }
    for (const raw of ["/%2e%2e/package.json", "/..%2fpackage.json", "/%2e%2e%2f%2e%2e%2fWindows/win.ini", "/js/..%2f..%2fpackage.json", "/%00"]) {
      const res = await rawGet(baseUrl, raw);
      assert.ok([400, 403, 404].includes(res.status), `${raw} -> ${res.status}`);
      assert.ok(!res.body.includes('"name"'), `${raw} no debe filtrar package.json`);
    }
  });
});

test("con SERVE_FRONTEND=false la raíz no existe", async () => {
  await withServer({ env: { SERVE_FRONTEND: "false" } }, async ({ call }) => {
    assert.equal((await call("GET", "/")).status, 404);
    assert.equal((await call("GET", `${API}/health`)).status, 200);
  });
});

test("la API tiene prioridad sobre los archivos estáticos", async () => {
  await withServer({ env: { SERVE_FRONTEND: "true" } }, async ({ call }) => {
    const res = await call("GET", `${API}/tasks`);
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.json));
  });
});

// --- Exportar, importar y estadísticas ---------------------------------------------------------------------

test("GET /tasks/export descarga JSON y CSV con su cabecera de descarga", async () => {
  await withServer({}, async ({ call }) => {
    await call("POST", `${API}/tasks`, { title: "Exportable", labels: ["a"] });
    const json = await call("GET", `${API}/tasks/export`);
    assert.equal(json.status, 200);
    assert.match(json.headers.get("content-type") ?? "", /application\/json/);
    assert.match(json.headers.get("content-disposition") ?? "", /^attachment; filename="taskflow-\d{4}-\d{2}-\d{2}\.json"$/);
    assert.equal(json.json.format, "taskflow-tasks");
    assert.equal(json.json.tasks[0].title, "Exportable");

    const csv = await call("GET", `${API}/tasks/export?format=csv`);
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get("content-type") ?? "", /text\/csv/);
    assert.match(csv.headers.get("content-disposition") ?? "", /\.csv"$/);
    assert.ok(csv.text.includes("Exportable"));

    const bad = await call("GET", `${API}/tasks/export?format=xml`);
    assert.equal(bad.status, 400);
    assert.equal((await call("POST", `${API}/tasks/export`, {})).status, 405);
  });
});

test("POST /tasks/import (merge) añade con ids nuevos y conserva las existentes", async () => {
  await withServer({}, async ({ call }) => {
    const existing = await call("POST", `${API}/tasks`, { title: "Ya estaba" });
    const res = await call("POST", `${API}/tasks/import`, { tasks: [{ id: existing.json.id, title: "Importada 1" }, { title: "Importada 2", status: "done" }] });
    assert.equal(res.status, 201);
    assert.deepEqual(res.json, { imported: 2, mode: "merge" });
    const list = (await call("GET", `${API}/tasks`)).json;
    assert.deepEqual(list.map((/** @type {any} */ t) => t.title), ["Importada 1", "Importada 2", "Ya estaba"]);
    assert.equal(new Set(list.map((/** @type {any} */ t) => t.id)).size, 3, "el id del archivo no se reutiliza");
    assert.equal(list[1].completed, true);
  });
});

test("POST /tasks/import (replace) sustituye todo; el modo hay que pedirlo", async () => {
  await withServer({}, async ({ call }) => {
    await call("POST", `${API}/tasks`, { title: "Se perderá" });
    const res = await call("POST", `${API}/tasks/import`, { mode: "replace", tasks: [{ title: "Nueva" }] });
    assert.deepEqual(res.json, { imported: 1, mode: "replace" });
    assert.deepEqual((await call("GET", `${API}/tasks`)).json.map((/** @type {any} */ t) => t.title), ["Nueva"]);
    assert.equal((await call("POST", `${API}/tasks/import`, { mode: "borrar", tasks: [{ title: "x" }] })).status, 400);
  });
});

test("importar un CSV exportado reproduce las tareas", async () => {
  await withServer({}, async ({ call }) => {
    await call("POST", `${API}/tasks`, { title: "Ida y vuelta", labels: ["x"], dueDate: "2026-12-31", checklist: [{ text: "paso", done: true }] });
    const csv = (await call("GET", `${API}/tasks/export?format=csv`)).text;
    const res = await call("POST", `${API}/tasks/import`, { format: "csv", data: csv, mode: "replace" });
    assert.equal(res.status, 201);
    const [task] = (await call("GET", `${API}/tasks`)).json;
    assert.equal(task.title, "Ida y vuelta");
    assert.deepEqual(task.labels, ["x"]);
    assert.equal(task.dueDate, "2026-12-31");
    assert.equal(task.checklist[0].text, "paso");
  });
});

test("importar es todo o nada: con un error no se guarda ninguna tarea", async () => {
  await withServer({}, async ({ call }) => {
    const res = await call("POST", `${API}/tasks/import`, { tasks: [{ title: "buena" }, { title: "" }] });
    assert.equal(res.status, 400);
    assert.equal(res.json.error.code, "VALIDATION_ERROR");
    assert.equal(res.json.error.details[0].field, "tasks[1].title");
    assert.deepEqual((await call("GET", `${API}/tasks`)).json, []);
  });
});

test("la importación admite cuerpos grandes (hasta 1 MB); el resto de rutas siguen limitadas a 10 KB", async () => {
  await withServer({}, async ({ call }) => {
    const big = Array.from({ length: 50 }, (_, i) => ({ title: `t${i}`, description: "d".repeat(1500) })); // ≈ 75 KB
    assert.equal((await call("POST", `${API}/tasks/import`, { tasks: big })).status, 201);
    assert.equal((await call("POST", `${API}/tasks`, { title: "x", description: "d".repeat(11_000) })).status, 413);
    const huge = { tasks: [{ title: "x", description: "d".repeat(1_100_000) }] };
    assert.equal((await call("POST", `${API}/tasks/import`, huge)).status, 413);
  });
});

test("GET /stats devuelve el informe y rechaza otros verbos", async () => {
  await withServer({}, async ({ call }) => {
    const a = await call("POST", `${API}/tasks`, { title: "A", priority: "high", labels: ["web"] });
    await call("PATCH", `${API}/tasks/${a.json.id}`, { status: "done" });
    await call("POST", `${API}/tasks`, { title: "B" });
    const res = await call("GET", `${API}/stats`);
    assert.equal(res.status, 200);
    assert.equal(res.json.totals.total, 2);
    assert.equal(res.json.totals.done, 1);
    assert.equal(res.json.totals.completionRate, 50);
    assert.equal(res.json.byLabel[0].name, "web");
    assert.equal(res.json.weekly.length, 8);
    assert.equal(res.json.recentlyCompleted[0].title, "A");
    assert.equal((await call("DELETE", `${API}/stats`)).status, 405);
  });
});

test("PATCH con una fecha límite anterior al inicio YA guardado responde 400 con el campo dueDate", async () => {
  await withServer({}, async ({ call }) => {
    const created = await call("POST", `${API}/tasks`, { title: "Fechas", startDate: "2026-12-10" });
    const res = await call("PATCH", `${API}/tasks/${created.json.id}`, { dueDate: "2026-12-01" });
    assert.equal(res.status, 400);
    assert.equal(res.json.error.code, "VALIDATION_ERROR");
    assert.equal(res.json.error.details[0].field, "dueDate");
    assert.equal((await call("GET", `${API}/tasks/${created.json.id}`)).json.dueDate, null, "no se guardó");
  });
});

test("GET /stats con filtros: filtra, devuelve las opciones de todas las tareas y rechaza lo inválido", async () => {
  await withServer({}, async ({ call }) => {
    await call("POST", `${API}/tasks`, { title: "A", priority: "high", labels: ["web"], assignee: "Ana" });
    await call("POST", `${API}/tasks`, { title: "B", priority: "low", labels: ["casa"] });
    const all = (await call("GET", `${API}/stats`)).json;
    assert.equal(all.totals.total, 2);
    assert.deepEqual(all.filters, {});
    const filtered = (await call("GET", `${API}/stats?priority=high&label=web&assignee=Ana`)).json;
    assert.equal(filtered.totals.total, 1);
    assert.deepEqual(filtered.filters, { priority: "high", label: "web", assignee: "Ana" });
    assert.deepEqual(filtered.facets, { labels: ["casa", "web"], assignees: ["Ana"] });
    assert.equal((await call("GET", `${API}/stats?from=2099-01-01`)).json.totals.total, 0);
    for (const bad of ["priority=urgente", "foo=1", "from=2026-02-30", "label=a&label=b", "from=2026-12-10&to=2026-12-01"]) {
      const res = await call("GET", `${API}/stats?${bad}`);
      assert.equal(res.status, 400, bad);
      assert.equal(res.json.error.code, "VALIDATION_ERROR");
    }
  });
});
