// Ciclo de vida del proceso: arrancar, negarse a arrancar sin configuración, puerto ocupado y apagado ordenado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer } from "../../server/src/index.js";
import { startTestServer, testConfig } from "./harness.mjs";

const ENTRY = new URL("../../server/src/index.js", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const NO_ENV_FILE = join(tmpdir(), "taskflow-sin-env", ".env");

/**
 * Lanza el servidor como un proceso real y espera a que termine (o a que cumpla `until`).
 * @param {Record<string, string>} env
 * @param {{ until?: (out: string) => boolean, timeoutMs?: number }} [options]
 */
function runProcess(env, { until, timeoutMs = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [ENTRY], { env: { PATH: process.env.PATH ?? "", SystemRoot: process.env.SystemRoot ?? "", ENV_FILE: NO_ENV_FILE, ...env } });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`el proceso no terminó en ${timeoutMs} ms\nstdout: ${stdout}\nstderr: ${stderr}`));
    }, timeoutMs);
    child.stdout.on("data", (c) => {
      stdout += c;
      if (until?.(stdout)) resolve({ child, stdout: () => stdout, stderr: () => stderr, exited: new Promise((r) => child.once("exit", (code, signal) => (clearTimeout(timer), r({ code, signal })))) });
    });
    child.stderr.on("data", (c) => (stderr += c));
    child.once("exit", (code) => {
      clearTimeout(timer);
      if (!until) resolve({ code, stdout, stderr });
    });
  });
}

test("sin PORT el proceso se niega a arrancar: código 1 y un mensaje claro, sin volcar una traza", async () => {
  const result = /** @type {any} */ (await runProcess({}));
  assert.equal(result.code, 1);
  assert.match(result.stderr, /No se pudo iniciar el servidor: El puerto no está definido/);
  assert.ok(!result.stderr.includes("    at "), "no debe imprimir la pila de llamadas");
  assert.equal(result.stdout, "");
});

test("con una configuración inválida también se niega a arrancar", async () => {
  const result = /** @type {any} */ (await runProcess({ PORT: "abc" }));
  assert.equal(result.code, 1);
  assert.match(result.stderr, /El puerto no es válido: abc/);
  const badCors = /** @type {any} */ (await runProcess({ PORT: "0", CORS_ORIGIN: "*" }));
  assert.equal(badCors.code, 1);
  assert.match(badCors.stderr, /CORS_ORIGIN/);
});

test("con un puerto ocupado el proceso falla con un mensaje claro (EADDRINUSE)", async () => {
  const busy = await startTestServer();
  try {
    const result = /** @type {any} */ (await runProcess({ PORT: String(busy.port), HOST: "127.0.0.1" }));
    assert.equal(result.code, 1);
    assert.match(result.stderr, new RegExp(`El puerto ${busy.port} ya está en uso`));
  } finally {
    await busy.close();
  }
});

test("startServer rechaza la promesa si el puerto está ocupado", async () => {
  const first = await startTestServer();
  try {
    await assert.rejects(startServer({ config: testConfig({ PORT: String(first.port), HOST: "127.0.0.1" }), logger: first.memory.logger }), /ya está en uso/);
  } finally {
    await first.close();
  }
});

test("arranca como proceso real, registra server_started en JSON y responde en /health", async () => {
  const run = /** @type {any} */ (await runProcess({ PORT: "0", NODE_ENV: "test" }, { until: (out) => out.includes("server_started") }));
  try {
    const started = JSON.parse(run.stdout().split("\n").find((l) => l.includes("server_started")));
    assert.equal(started.level, "info");
    assert.equal(started.host, "127.0.0.1");
    assert.ok(started.port > 0);
    const res = await fetch(`http://127.0.0.1:${started.port}/api/v1/health`);
    assert.equal(res.status, 200);
  } finally {
    run.child.kill();
  }
});

test("el apagado ordenado deja de aceptar conexiones y termina (también si se pide dos veces)", async () => {
  const server = await startTestServer();
  assert.equal((await server.call("GET", "/api/v1/health")).status, 200);
  const first = server.shutdown("test");
  const second = server.shutdown("otra vez");
  assert.equal(first, second, "es idempotente: devuelve la misma promesa");
  await first;
  await assert.rejects(fetch(`${server.baseUrl}/api/v1/health`), "ya no acepta conexiones");
  const events = server.memory.lines().map((l) => l.msg);
  assert.ok(events.includes("shutdown_started"));
  assert.ok(events.includes("shutdown_complete"));
  assert.equal(events.filter((e) => e === "shutdown_started").length, 1, "solo se registra una vez");
});

test("al apagar se marca como 'no listo' ANTES de cerrar (los balanceadores dejan de enviar tráfico)", async () => {
  const server = await startTestServer();
  assert.equal(server.app.locals.state.shuttingDown, false);
  const closing = server.shutdown("test");
  assert.equal(server.app.locals.state.shuttingDown, true);
  await closing;
});

test("una conexión keep-alive inactiva no retrasa el apagado", async () => {
  const server = await startTestServer();
  await server.call("GET", "/api/v1/health"); // deja una conexión abierta
  const started = Date.now();
  await server.shutdown("test");
  assert.ok(Date.now() - started < 2000, `tardó ${Date.now() - started} ms`);
});

test("si una petición se queda colgada, el apagado se fuerza al agotar el tiempo máximo", async () => {
  const server = await startTestServer({ env: { SHUTDOWN_TIMEOUT_MS: "150" } });
  // Conexión TCP que envía solo la mitad de una petición y se queda esperando
  const socket = createConnection({ port: server.port, host: "127.0.0.1" });
  await new Promise((resolve) => socket.once("connect", resolve));
  socket.write("POST /api/v1/tasks HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: 100\r\n\r\n{");
  socket.on("error", () => {});
  await new Promise((resolve) => setTimeout(resolve, 50));
  const started = Date.now();
  await server.shutdown("test");
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 3000, `el apagado debe forzarse (tardó ${elapsed} ms)`);
  assert.ok(server.memory.lines().some((l) => l.msg === "shutdown_forced"), "debe avisar de que lo forzó");
  socket.destroy();
});

test("SIGTERM apaga el proceso con orden y código 0 (solo en sistemas con señales POSIX)", { skip: process.platform === "win32" && "Windows no entrega SIGTERM a los manejadores de Node" }, async () => {
  const run = /** @type {any} */ (await runProcess({ PORT: "0", NODE_ENV: "test" }, { until: (out) => out.includes("server_started") }));
  run.child.kill("SIGTERM");
  const { code } = await run.exited;
  assert.equal(code, 0);
  assert.match(run.stdout(), /shutdown_complete/);
});
