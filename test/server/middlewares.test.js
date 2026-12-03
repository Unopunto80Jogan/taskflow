// Middlewares y utilidades transversales, probados de forma aislada con peticiones y respuestas simuladas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { errorHandler } from "../../server/src/middlewares/error-handler.js";
import { apiNotFound, noStore, notFound, requireJson } from "../../server/src/middlewares/http-guards.js";
import { methodNotAllowed } from "../../server/src/middlewares/method-not-allowed.js";
import { rateLimit } from "../../server/src/middlewares/rate-limit.js";
import { requestId } from "../../server/src/middlewares/request-id.js";
import { requestLogger } from "../../server/src/middlewares/request-logger.js";
import { loadSecurityHeaders, securityHeaders } from "../../server/src/middlewares/security-headers.js";
import { createLogger, serializeError, silentLogger } from "../../server/src/utils/logger.js";

/** Respuesta simulada: registra estado, cabeceras y cuerpo. */
function fakeRes() {
  const res = /** @type {any} */ (new EventEmitter());
  res.statusCode = 200;
  res.headers = {};
  res.locals = {};
  res.headersSent = false;
  res.body = undefined;
  res.status = (/** @type {number} */ code) => ((res.statusCode = code), res);
  res.set = (/** @type {any} */ a, /** @type {string} */ b) => {
    if (typeof a === "string") res.headers[a.toLowerCase()] = b;
    else for (const [k, v] of Object.entries(a)) res.headers[k.toLowerCase()] = v;
    return res;
  };
  res.setHeader = (/** @type {string} */ k, /** @type {string} */ v) => ((res.headers[k.toLowerCase()] = v), res);
  res.json = (/** @type {unknown} */ body) => ((res.body = body), res);
  res.type = () => res;
  res.send = (/** @type {unknown} */ body) => ((res.body = body), res);
  res.end = () => res;
  return res;
}
const fakeReq = (/** @type {object} */ extra = {}) => ({ method: "GET", originalUrl: "/x", headers: {}, get(/** @type {string} */ h) { return /** @type {any} */ (this).headers[h.toLowerCase()]; }, ...extra });

// --- logger ------------------------------------------------------------------------------------------------

test("el logger escribe una línea JSON por evento, con hora, nivel y mensaje", () => {
  const out = [];
  const logger = createLogger({ level: "debug", stream: { write: (c) => out.push(c) }, clock: () => new Date("2026-12-03T10:00:00.000Z") });
  logger.info("hola", { a: 1 });
  assert.equal(out.length, 1);
  assert.ok(out[0].endsWith("\n"));
  assert.deepEqual(JSON.parse(out[0]), { time: "2026-12-03T10:00:00.000Z", level: "info", msg: "hola", a: 1 });
});

test("el logger respeta el nivel mínimo", () => {
  const out = [];
  const err = [];
  const logger = createLogger({ level: "warn", stream: { write: (c) => out.push(c) }, errorStream: { write: (c) => err.push(c) } });
  logger.debug("d");
  logger.info("i");
  logger.warn("w");
  logger.error("e");
  assert.equal(out.length, 1);
  assert.equal(err.length, 1);
  assert.equal(JSON.parse(out[0]).level, "warn");
});

test("los errores van a la salida de errores (como console.error) y lo demás a la estándar", () => {
  const out = [];
  const err = [];
  const logger = createLogger({ level: "debug", stream: { write: (c) => out.push(c) }, errorStream: { write: (c) => err.push(c) } });
  logger.debug("d");
  logger.info("i");
  logger.warn("w");
  logger.error("e");
  assert.deepEqual(out.map((l) => JSON.parse(l).level), ["debug", "info", "warn"]);
  assert.deepEqual(err.map((l) => JSON.parse(l).level), ["error"]);
});

test("el nivel silent no escribe nada y silentLogger tampoco", () => {
  const out = [];
  const logger = createLogger({ level: "silent", stream: { write: (c) => out.push(c) }, errorStream: { write: (c) => out.push(c) } });
  logger.error("e");
  silentLogger.error("e");
  assert.equal(out.length, 0);
});

test("serializeError conserva nombre, mensaje y traza; y tolera valores que no son Error", () => {
  const e = serializeError(new TypeError("boom"));
  assert.equal(e.name, "TypeError");
  assert.equal(e.message, "boom");
  assert.match(String(e.stack), /boom/);
  assert.deepEqual(serializeError("texto"), { name: "NonError", message: "texto" });
  assert.deepEqual(serializeError(null), { name: "NonError", message: "null" });
});

// --- request id --------------------------------------------------------------------------------------------

test("requestId genera un identificador, lo guarda y lo devuelve en la cabecera", () => {
  const res = fakeRes();
  let called = false;
  requestId({ generateId: () => "gen-1" })(/** @type {any} */ (fakeReq()), res, () => (called = true));
  assert.equal(res.locals.requestId, "gen-1");
  assert.equal(res.headers["x-request-id"], "gen-1");
  assert.ok(called, "debe ceder el control con next()");
});

test("requestId respeta el identificador del cliente si es seguro", () => {
  const res = fakeRes();
  requestId({ generateId: () => "gen" })(/** @type {any} */ (fakeReq({ headers: { "x-request-id": "abc-123_X.9" } })), res, () => {});
  assert.equal(res.locals.requestId, "abc-123_X.9");
});

test("requestId descarta identificadores peligrosos (saltos de línea, demasiado largos, vacíos)", () => {
  for (const bad of ["a\nb", "x".repeat(65), "con espacio", "<script>", "a/b", ""]) {
    const res = fakeRes();
    requestId({ generateId: () => "gen" })(/** @type {any} */ (fakeReq({ headers: { "x-request-id": bad } })), res, () => {});
    assert.equal(res.locals.requestId, "gen", JSON.stringify(bad));
  }
});

// --- logger de peticiones ----------------------------------------------------------------------------------

test("requestLogger registra al TERMINAR la respuesta: método, url, estado, duración y requestId", () => {
  const lines = [];
  const logger = { debug() {}, info: (/** @type {string} */ m, /** @type {any} */ f) => lines.push(["info", m, f]), warn: (/** @type {string} */ m, /** @type {any} */ f) => lines.push(["warn", m, f]), error: (/** @type {string} */ m, /** @type {any} */ f) => lines.push(["error", m, f]) };
  let t = 100;
  const middleware = requestLogger(logger, { clock: () => t });
  const res = fakeRes();
  res.locals.requestId = "r1";
  let nextCalled = false;
  middleware(/** @type {any} */ (fakeReq({ method: "POST", originalUrl: "/api/v1/tasks" })), res, () => (nextCalled = true));
  assert.ok(nextCalled, "debe ceder el control");
  assert.equal(lines.length, 0, "todavía no ha terminado: no se registra nada");
  t = 112.5;
  res.statusCode = 201;
  res.emit("finish");
  assert.deepEqual(lines, [["info", "request", { requestId: "r1", method: "POST", url: "/api/v1/tasks", status: 201, durationMs: 12.5 }]]);
});

test("requestLogger usa warn para 4xx y error para 5xx", () => {
  /** @type {string[]} */ const levels = [];
  const logger = { debug() {}, info: () => levels.push("info"), warn: () => levels.push("warn"), error: () => levels.push("error") };
  for (const status of [200, 301, 400, 404, 429, 500, 503]) {
    const res = fakeRes();
    requestLogger(logger)(/** @type {any} */ (fakeReq()), res, () => {});
    res.statusCode = status;
    res.emit("finish");
  }
  assert.deepEqual(levels, ["info", "info", "warn", "warn", "warn", "error", "error"]);
});

// --- límite de peticiones ----------------------------------------------------------------------------------

test("rateLimit deja pasar hasta el máximo y responde 429 con Retry-After al superarlo", () => {
  const now = 0;
  const limit = rateLimit({ max: 2, windowMs: 10_000, now: () => now });
  /** @param {string} ip */
  const hit = (ip) => {
    const res = fakeRes();
    let passed = false;
    limit(/** @type {any} */ (fakeReq({ ip })), res, () => (passed = true));
    return { res, passed };
  };
  assert.equal(hit("1.1.1.1").passed, true);
  const second = hit("1.1.1.1");
  assert.equal(second.passed, true);
  assert.equal(second.res.headers["ratelimit-remaining"], "0");
  const third = hit("1.1.1.1");
  assert.equal(third.passed, false);
  assert.equal(third.res.statusCode, 429);
  assert.equal(third.res.body.error.code, "RATE_LIMITED");
  assert.equal(third.res.headers["retry-after"], "10");
  assert.equal(third.res.headers["ratelimit-limit"], "2");
});

test("rateLimit cuenta cada cliente por separado y se reinicia al acabar la ventana", () => {
  let now = 0;
  const limit = rateLimit({ max: 1, windowMs: 1000, now: () => now });
  const ok = (/** @type {string} */ ip) => {
    let passed = false;
    limit(/** @type {any} */ (fakeReq({ ip })), fakeRes(), () => (passed = true));
    return passed;
  };
  assert.equal(ok("a"), true);
  assert.equal(ok("a"), false);
  assert.equal(ok("b"), true, "otro cliente tiene su propio contador");
  now = 1001;
  assert.equal(ok("a"), true, "nueva ventana");
});

test("rateLimit informa del tiempo restante hasta el reinicio", () => {
  let now = 0;
  const limit = rateLimit({ max: 5, windowMs: 60_000, now: () => now });
  const res1 = fakeRes();
  limit(/** @type {any} */ (fakeReq({ ip: "x" })), res1, () => {});
  assert.equal(res1.headers["ratelimit-reset"], "60");
  now = 45_000;
  const res2 = fakeRes();
  limit(/** @type {any} */ (fakeReq({ ip: "x" })), res2, () => {});
  assert.equal(res2.headers["ratelimit-reset"], "15");
  assert.equal(res2.headers["ratelimit-remaining"], "3");
});

test("rateLimit no acumula memoria sin límite: purga clientes vencidos", () => {
  let now = 0;
  const limit = rateLimit({ max: 1, windowMs: 1000, now: () => now });
  for (let i = 0; i < 10_000; i++) limit(/** @type {any} */ (fakeReq({ ip: `ip${i}` })), fakeRes(), () => {});
  now = 5000; // todos vencidos
  // La siguiente petición dispara la purga y se atiende con normalidad
  let passed = false;
  limit(/** @type {any} */ (fakeReq({ ip: "nuevo" })), fakeRes(), () => (passed = true));
  assert.equal(passed, true);
});

// --- errores -----------------------------------------------------------------------------------------------

test("errorHandler: NOT_FOUND -> 404 sin registrar error", () => {
  /** @type {unknown[]} */ const logged = [];
  const handler = errorHandler({ ...silentLogger, error: (...a) => logged.push(a) });
  const res = fakeRes();
  handler(new Error("NOT_FOUND"), /** @type {any} */ (fakeReq()), res, () => assert.fail("no debe delegar"));
  assert.equal(res.statusCode, 404);
  assert.equal(res.body.error.code, "NOT_FOUND");
  assert.equal(logged.length, 0, "un 404 no es un fallo del servidor");
});

test("errorHandler: JSON mal formado -> 400 y cuerpo demasiado grande -> 413", () => {
  const handler = errorHandler(silentLogger);
  const a = fakeRes();
  handler(Object.assign(new SyntaxError("x"), { type: "entity.parse.failed" }), /** @type {any} */ (fakeReq()), a, () => {});
  assert.equal(a.statusCode, 400);
  assert.equal(a.body.error.code, "INVALID_JSON");
  const b = fakeRes();
  handler(Object.assign(new Error("x"), { type: "entity.too.large" }), /** @type {any} */ (fakeReq()), b, () => {});
  assert.equal(b.statusCode, 413);
  assert.equal(b.body.error.code, "PAYLOAD_TOO_LARGE");
});

test("errorHandler: cualquier otro fallo -> 500 GENÉRICO y la traza solo va al log", () => {
  /** @type {any[]} */ const logged = [];
  const handler = errorHandler({ ...silentLogger, error: (m, f) => logged.push([m, f]) });
  const res = fakeRes();
  res.locals.requestId = "rid";
  const secret = new Error("ECONNREFUSED postgres://admin:S3CRET@db.internal:5432");
  handler(secret, /** @type {any} */ (fakeReq({ method: "GET", originalUrl: "/api/v1/tasks" })), res, () => {});
  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.body, { error: { code: "INTERNAL_ERROR", message: "Error interno del servidor" } });
  assert.ok(!JSON.stringify(res.body).includes("S3CRET"), "no se filtra nada sensible al cliente");
  assert.equal(logged.length, 1);
  assert.equal(logged[0][0], "unhandled_error");
  assert.equal(logged[0][1].requestId, "rid");
  assert.match(logged[0][1].err.message, /S3CRET/, "el operador SÍ ve el detalle en el log");
  assert.match(logged[0][1].err.stack, /Error/);
});

test("errorHandler: un error que ya trae su propio estado 4xx se respeta (URL mal codificada, etc.)", () => {
  const handler = errorHandler(silentLogger);
  for (const [shape, expected] of [[{ status: 400 }, 400], [{ statusCode: 431 }, 431], [{ status: 404 }, 404], [{ status: 499 }, 499]]) {
    const res = fakeRes();
    handler(Object.assign(new Error("cliente"), shape), /** @type {any} */ (fakeReq()), res, () => {});
    assert.equal(res.statusCode, expected);
    assert.equal(res.body.error.code, "BAD_REQUEST");
  }
  // Un 5xx propio NO se respeta: siempre es un 500 genérico
  for (const status of [500, 502, 503]) {
    const res = fakeRes();
    handler(Object.assign(new Error("servidor"), { status }), /** @type {any} */ (fakeReq()), res, () => {});
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.error.code, "INTERNAL_ERROR");
  }
});

test("errorHandler tolera que se lance algo que no es un Error (texto, null, undefined)", () => {
  const handler = errorHandler(silentLogger);
  for (const thrown of ["texto", null, undefined, 42, { type: "otro" }]) {
    const res = fakeRes();
    handler(thrown, /** @type {any} */ (fakeReq()), res, () => {});
    assert.equal(res.statusCode, 500, String(thrown));
  }
});

test("errorHandler: si la respuesta ya empezó a enviarse, delega en Express", () => {
  const handler = errorHandler(silentLogger);
  const res = fakeRes();
  res.headersSent = true;
  let delegated = /** @type {unknown} */ (null);
  const err = new Error("tarde");
  handler(err, /** @type {any} */ (fakeReq()), res, (e) => (delegated = e));
  assert.equal(delegated, err);
  assert.equal(res.body, undefined, "no intenta escribir otra respuesta");
});

// --- guardas HTTP ------------------------------------------------------------------------------------------

test("apiNotFound y notFound responden 404", () => {
  const a = fakeRes();
  apiNotFound(/** @type {any} */ (fakeReq({ method: "GET", originalUrl: "/api/v1/x" })), a, () => {});
  assert.equal(a.statusCode, 404);
  assert.equal(a.body.error.code, "ROUTE_NOT_FOUND");
  assert.match(a.body.error.message, /GET \/api\/v1\/x/);
  const b = fakeRes();
  notFound(/** @type {any} */ (fakeReq()), b, () => {});
  assert.equal(b.statusCode, 404);
});

test("requireJson: solo exige JSON si hay cuerpo y el método lo admite", () => {
  /** @param {string} method @param {Record<string, string>} headers @param {string | null} is */
  const run = (method, headers, is) => {
    const res = fakeRes();
    let passed = false;
    requireJson(/** @type {any} */ ({ ...fakeReq({ method, headers }), is: () => is }), res, () => (passed = true));
    return { passed, status: res.statusCode };
  };
  assert.equal(run("GET", { "content-length": "5" }, null).passed, true, "GET no tiene cuerpo");
  assert.equal(run("DELETE", { "content-length": "5" }, null).passed, true);
  assert.equal(run("POST", {}, null).passed, true, "sin cuerpo no hay nada que exigir");
  assert.equal(run("POST", { "content-length": "0" }, null).passed, true);
  assert.equal(run("POST", { "content-length": "9" }, "application/json").passed, true);
  const bad = run("PATCH", { "content-length": "9" }, null);
  assert.equal(bad.passed, false);
  assert.equal(bad.status, 415);
  assert.equal(run("PUT", { "transfer-encoding": "chunked" }, null).status, 415);
});

test("noStore añade Cache-Control: no-store y cede el control", () => {
  const res = fakeRes();
  let called = false;
  noStore(/** @type {any} */ (fakeReq()), res, () => (called = true));
  assert.equal(res.headers["cache-control"], "no-store");
  assert.ok(called);
});

test("methodNotAllowed responde 405 con la cabecera Allow; OPTIONS informa sin error", () => {
  const handler = methodNotAllowed(["GET", "POST"]);
  const res = fakeRes();
  handler(/** @type {any} */ (fakeReq({ method: "PUT" })), res, () => {});
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.allow, "GET, POST");
  assert.equal(res.body.error.code, "METHOD_NOT_ALLOWED");
  const options = fakeRes();
  handler(/** @type {any} */ (fakeReq({ method: "OPTIONS" })), options, () => {});
  assert.equal(options.statusCode, 204);
  assert.equal(options.headers.allow, "GET, POST");
});

// --- cabeceras de seguridad --------------------------------------------------------------------------------

test("securityHeaders añade todas las cabeceras recibidas y cede el control", () => {
  const res = fakeRes();
  let called = false;
  securityHeaders({ "X-Test": "1", "X-Other": "dos" })(/** @type {any} */ (fakeReq()), res, () => (called = true));
  assert.deepEqual(res.headers, { "x-test": "1", "x-other": "dos" });
  assert.ok(called);
});

test("loadSecurityHeaders lee las cabeceras globales de un vercel.json", () => {
  const dir = mkdtempSync(join(tmpdir(), "taskflow-vercel-"));
  try {
    const file = join(dir, "vercel.json");
    writeFileSync(file, JSON.stringify({ headers: [{ source: "/otra", headers: [{ key: "X-No", value: "1" }] }, { source: "/(.*)", headers: [{ key: "X-A", value: "uno" }, { key: "X-B", value: "dos" }] }] }));
    assert.deepEqual(loadSecurityHeaders(file), { "X-A": "uno", "X-B": "dos" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("loadSecurityHeaders con archivo ausente o inválido devuelve {} y lo comunica", () => {
  const warnings = [];
  assert.deepEqual(loadSecurityHeaders(join(tmpdir(), "no-existe", "vercel.json"), { warn: (m) => warnings.push(m) }), {});
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /No se pudieron cargar/);
  const dir = mkdtempSync(join(tmpdir(), "taskflow-vercel-"));
  try {
    const file = join(dir, "vercel.json");
    writeFileSync(file, "{ esto no es json");
    assert.deepEqual(loadSecurityHeaders(file, { warn: (m) => warnings.push(m) }), {});
    assert.equal(warnings.length, 2);
    writeFileSync(file, "{}");
    assert.deepEqual(loadSecurityHeaders(file), {}, "sin sección headers");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("las cabeceras de seguridad del vercel.json real incluyen la CSP estricta", () => {
  const headers = loadSecurityHeaders(new URL("../../vercel.json", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
  assert.match(headers["Content-Security-Policy"], /default-src 'self'/);
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["X-Frame-Options"], "DENY");
});
