// Configuración del entorno (12-Factor): el servidor debe negarse a arrancar sin lo vital y rechazar lo absurdo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig, parseEnv } from "../../server/src/config/env.js";

test("sin PORT el servidor se niega a arrancar con el mensaje del enunciado", () => {
  assert.throws(() => parseEnv({}), { message: "El puerto no está definido" });
  assert.throws(() => parseEnv({ PORT: "" }), { message: "El puerto no está definido" });
  assert.throws(() => parseEnv({ PORT: "   " }), { message: "El puerto no está definido" });
});

test("un PORT que no es un puerto válido se rechaza", () => {
  for (const port of ["abc", "-1", "65536", "3000.5", "30 00", "1e3"]) {
    assert.throws(() => parseEnv({ PORT: port }), /El puerto no es válido/, `PORT=${port}`);
  }
});

test("los límites del puerto (0 y 65535) son válidos", () => {
  assert.equal(parseEnv({ PORT: "0" }).port, 0);
  assert.equal(parseEnv({ PORT: "65535" }).port, 65535);
});

test("valores por defecto seguros", () => {
  const config = parseEnv({ PORT: "3000" });
  assert.equal(config.port, 3000);
  assert.equal(config.host, "127.0.0.1", "por defecto solo accesible desde el propio equipo");
  assert.equal(config.nodeEnv, "development");
  assert.equal(config.logLevel, "info");
  assert.deepEqual(config.corsOrigins, [], "sin CORS_ORIGIN, CORS desactivado");
  assert.equal(config.serveFrontend, true);
  assert.equal(config.rateLimitMax, 100);
  assert.equal(config.rateLimitWindowMs, 60_000);
  assert.equal(config.trustProxy, false);
  assert.equal(config.shutdownTimeoutMs, 10_000);
});

test("la configuración es inmutable", () => {
  const config = parseEnv({ PORT: "3000", CORS_ORIGIN: "http://localhost:5173" });
  assert.ok(Object.isFrozen(config));
  assert.ok(Object.isFrozen(config.corsOrigins));
  assert.throws(() => {
    "use strict";
    /** @type {any} */ (config).port = 1;
  }, TypeError);
});

test("NODE_ENV y LOG_LEVEL solo admiten los valores conocidos", () => {
  assert.throws(() => parseEnv({ PORT: "1", NODE_ENV: "staging" }), /NODE_ENV debe ser uno de/);
  assert.throws(() => parseEnv({ PORT: "1", LOG_LEVEL: "verbose" }), /LOG_LEVEL debe ser uno de/);
  for (const env of ["development", "test", "production"]) assert.equal(parseEnv({ PORT: "1", NODE_ENV: env }).nodeEnv, env);
  for (const level of ["debug", "info", "warn", "error", "silent"]) assert.equal(parseEnv({ PORT: "1", LOG_LEVEL: level }).logLevel, level);
});

test("CORS_ORIGIN: lista separada por comas, con espacios tolerados", () => {
  const config = parseEnv({ PORT: "1", CORS_ORIGIN: " http://localhost:5173 ,https://taskflow.example.com," });
  assert.deepEqual(config.corsOrigins, ["http://localhost:5173", "https://taskflow.example.com"]);
});

test("CORS_ORIGIN rechaza el comodín, las rutas y lo que no es un origen", () => {
  assert.throws(() => parseEnv({ PORT: "1", CORS_ORIGIN: "*" }), /origen no válido/);
  assert.throws(() => parseEnv({ PORT: "1", CORS_ORIGIN: "localhost:5173" }), /solo orígenes|origen no válido/);
  assert.throws(() => parseEnv({ PORT: "1", CORS_ORIGIN: "http://localhost:5173/app" }), /solo orígenes/);
  assert.throws(() => parseEnv({ PORT: "1", CORS_ORIGIN: "http://localhost:5173/" }), /solo orígenes/);
  assert.throws(() => parseEnv({ PORT: "1", CORS_ORIGIN: "no es una url" }), /origen no válido/);
});

test("los booleanos aceptan true/false/1/0/yes/no y rechazan el resto", () => {
  for (const v of ["true", "TRUE", "1", "yes"]) assert.equal(parseEnv({ PORT: "1", SERVE_FRONTEND: v }).serveFrontend, true, v);
  for (const v of ["false", "False", "0", "no"]) assert.equal(parseEnv({ PORT: "1", SERVE_FRONTEND: v }).serveFrontend, false, v);
  assert.throws(() => parseEnv({ PORT: "1", SERVE_FRONTEND: "quizá" }), /SERVE_FRONTEND debe ser true o false/);
});

test("los límites numéricos deben ser enteros positivos", () => {
  assert.equal(parseEnv({ PORT: "1", RATE_LIMIT_MAX: "5", RATE_LIMIT_WINDOW_MS: "1000", SHUTDOWN_TIMEOUT_MS: "50" }).rateLimitMax, 5);
  for (const name of ["RATE_LIMIT_MAX", "RATE_LIMIT_WINDOW_MS", "SHUTDOWN_TIMEOUT_MS"]) {
    for (const bad of ["0", "-3", "1.5", "mucho"]) {
      assert.throws(() => parseEnv({ PORT: "1", [name]: bad }), new RegExp(`${name} debe ser un entero positivo`), `${name}=${bad}`);
    }
  }
});

test("TRUST_PROXY admite booleano o número de saltos", () => {
  assert.equal(parseEnv({ PORT: "1", TRUST_PROXY: "true" }).trustProxy, true);
  assert.equal(parseEnv({ PORT: "1", TRUST_PROXY: "false" }).trustProxy, false);
  assert.equal(parseEnv({ PORT: "1", TRUST_PROXY: "2" }).trustProxy, 2);
  assert.throws(() => parseEnv({ PORT: "1", TRUST_PROXY: "tal vez" }), /TRUST_PROXY debe ser true o false/);
});

test("HOST vacío vuelve al valor seguro por defecto", () => {
  assert.equal(parseEnv({ PORT: "1", HOST: "" }).host, "127.0.0.1");
  assert.equal(parseEnv({ PORT: "1", HOST: "0.0.0.0" }).host, "0.0.0.0");
});

test("loadConfig lee el archivo .env, y el entorno real tiene prioridad sobre el archivo", () => {
  const dir = mkdtempSync(join(tmpdir(), "taskflow-env-"));
  try {
    const envFile = join(dir, ".env");
    writeFileSync(envFile, "PORT=4100\nLOG_LEVEL=warn\n# comentario\nHOST=0.0.0.0\n");
    // Solo del archivo
    const fromFile = loadConfig({ env: {}, envFile });
    assert.equal(fromFile.port, 4100);
    assert.equal(fromFile.logLevel, "warn");
    assert.equal(fromFile.host, "0.0.0.0");
    // Con la variable también en el entorno real: gana el entorno
    const override = loadConfig({ env: { PORT: "5200" }, envFile });
    assert.equal(override.port, 5200);
    assert.equal(override.logLevel, "warn");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("loadConfig sin archivo .env y sin PORT falla con el mensaje claro", () => {
  assert.throws(() => loadConfig({ env: {}, envFile: join(tmpdir(), "no-existe-taskflow", ".env") }), { message: "El puerto no está definido" });
});

test("loadConfig sin archivo funciona si el entorno ya trae la configuración (contenedores)", () => {
  const config = loadConfig({ env: { PORT: "8080", NODE_ENV: "production" }, envFile: join(tmpdir(), "no-existe-taskflow", ".env") });
  assert.equal(config.port, 8080);
  assert.equal(config.nodeEnv, "production");
});

test("ENV_FILE permite indicar otra ruta para el .env", () => {
  const dir = mkdtempSync(join(tmpdir(), "taskflow-env-"));
  try {
    const envFile = join(dir, "custom.env");
    writeFileSync(envFile, "PORT=6100\n");
    assert.equal(loadConfig({ env: { ENV_FILE: envFile } }).port, 6100);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
