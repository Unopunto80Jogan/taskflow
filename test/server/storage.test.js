// Elección y arranque del almacenamiento: configuración de DATABASE_URL, repositorio perezoso y adaptador de Neon.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseEnv } from "../../server/src/config/env.js";
import { createNeonDb } from "../../server/src/db/neon.js";
import { createLazyRepository, createRepository } from "../../server/src/repositories/index.js";
import { createMemoryTaskRepository } from "../../server/src/repositories/memory.repository.js";
import { createLogger } from "../../server/src/utils/logger.js";
import { createTestDb } from "./pglite-db.mjs";

const SECRET = "s3cr3t-P4ssw0rd";
const URL_OK = `postgresql://usuario:${SECRET}@ep-ejemplo.eu-central-1.aws.neon.tech/neondb?sslmode=require`;

/** Logger que guarda todo lo que se escribe, para comprobar que nunca aparece un secreto. */
function recordingLogger() {
  /** @type {string[]} */
  const lines = [];
  const sink = { write: (/** @type {string} */ line) => void lines.push(line) };
  return { logger: createLogger({ level: "debug", stream: sink, errorStream: sink }), lines };
}

// ---------------------------------------------------------------- configuración

test("DATABASE_URL es opcional: sin ella (o vacía) se usa la memoria", () => {
  assert.equal(parseEnv({ PORT: "3000" }).databaseUrl, null);
  assert.equal(parseEnv({ PORT: "3000", DATABASE_URL: "" }).databaseUrl, null);
  assert.equal(parseEnv({ PORT: "3000", DATABASE_URL: "   " }).databaseUrl, null);
});

test("DATABASE_URL acepta postgres:// y postgresql://", () => {
  assert.equal(parseEnv({ PORT: "3000", DATABASE_URL: URL_OK }).databaseUrl, URL_OK);
  assert.equal(parseEnv({ PORT: "3000", DATABASE_URL: " postgres://u:p@host/db " }).databaseUrl, "postgres://u:p@host/db");
});

test("DATABASE_URL inválida se rechaza SIN repetir su valor en el mensaje (contiene la contraseña)", () => {
  for (const bad of [`mysql://u:${SECRET}@host/db`, `http://u:${SECRET}@host/db`, `no es una url ${SECRET}`, `postgres://u:${SECRET}@/db`, `${SECRET}`]) {
    assert.throws(
      () => parseEnv({ PORT: "3000", DATABASE_URL: bad }),
      (error) => {
        assert.match(/** @type {Error} */ (error).message, /DATABASE_URL/);
        assert.ok(!/** @type {Error} */ (error).message.includes(SECRET), "el mensaje no debe contener la contraseña");
        return true;
      },
      bad.replace(SECRET, "***"),
    );
  }
});

// ---------------------------------------------------------------- elección de repositorio

test("createRepository sin DATABASE_URL devuelve el repositorio en memoria y no carga el driver de Postgres", async () => {
  const { logger, lines } = recordingLogger();
  const repository = await createRepository({ databaseUrl: null }, logger);
  await repository.insert(/** @type {any} */ ({ id: "a", title: "A", completed: false }));
  assert.equal((await repository.findAll()).length, 1);
  assert.match(lines.join(""), /"driver":"memory"/);
  assert.match(lines.join(""), /"persistent":false/);
});

// ---------------------------------------------------------------- repositorio perezoso

test("createLazyRepository no inicializa nada hasta la primera operación y solo lo hace una vez", async () => {
  let inits = 0;
  const lazy = createLazyRepository(async () => (inits++, createMemoryTaskRepository()));
  assert.equal(inits, 0);
  await lazy.insert(/** @type {any} */ ({ id: "a", title: "A", completed: false }));
  await lazy.findAll();
  await Promise.all([lazy.findById("a"), lazy.findAll(), lazy.delete("a")]);
  assert.equal(inits, 1, "varias peticiones simultáneas comparten la misma inicialización");
});

test("createLazyRepository reintenta si la inicialización falla (un fallo puntual no deja la función rota para siempre)", async () => {
  let attempts = 0;
  const lazy = createLazyRepository(async () => {
    if (++attempts === 1) throw new Error("la base de datos aún no responde");
    return createMemoryTaskRepository();
  });
  await assert.rejects(lazy.findAll(), /aún no responde/);
  assert.deepEqual(await lazy.findAll(), []);
  assert.equal(attempts, 2);
});

test("createLazyRepository delega cada operación del contrato", async () => {
  const calls = [];
  const spy = Object.fromEntries(["findAll", "findById", "insert", "update", "delete", "deleteCompleted", "replaceAll"].map((name) => [name, async (...args) => (calls.push([name, args]), name === "findById" ? null : name === "update" || name === "delete" ? true : name === "deleteCompleted" ? 3 : [])]));
  const lazy = createLazyRepository(async () => /** @type {any} */ (spy));
  await lazy.findAll();
  await lazy.findById("x");
  await lazy.insert(/** @type {any} */ ({ id: "t" }));
  assert.equal(await lazy.update(/** @type {any} */ ({ id: "t" })), true);
  assert.equal(await lazy.delete("t"), true);
  assert.equal(await lazy.deleteCompleted(), 3);
  await lazy.replaceAll([]);
  assert.deepEqual(calls.map(([name]) => name), ["findAll", "findById", "insert", "update", "delete", "deleteCompleted", "replaceAll"]);
  assert.deepEqual(calls[1][1], ["x"]);
});

// ---------------------------------------------------------------- adaptador de Neon (sin red)

test("el adaptador de Neon pasa el texto y los parámetros al driver y devuelve las filas", async () => {
  const seen = { url: "", queries: /** @type {Array<[string, unknown[]]>} */ ([]) };
  const driver = {
    neon: (/** @type {string} */ url) => {
      seen.url = url;
      return { query: async (/** @type {string} */ text, /** @type {unknown[]} */ params) => (seen.queries.push([text, params]), [{ id: "fila" }]) };
    },
  };
  const db = await createNeonDb(URL_OK, { loadDriver: async () => driver });
  assert.equal(seen.url, URL_OK);
  assert.deepEqual(await db.query("SELECT $1", [7]), [{ id: "fila" }]);
  await db.query("SELECT 1");
  assert.deepEqual(seen.queries, [["SELECT $1", [7]], ["SELECT 1", []]]);
});

test("el adaptador de Neon envía el lote como UNA transacción, en orden", async () => {
  const txnCalls = [];
  const driver = {
    neon: () => ({
      transaction: async (/** @type {(txn: any) => unknown[]} */ build) => {
        const queries = build({ query: (/** @type {string} */ text, /** @type {unknown[]} */ params) => ({ text, params }) });
        txnCalls.push(queries);
      },
    }),
  };
  const db = await createNeonDb(URL_OK, { loadDriver: async () => driver });
  await db.batch([{ text: "DELETE FROM tasks" }, { text: "INSERT INTO tasks VALUES ($1)", params: ["x"] }]);
  assert.equal(txnCalls.length, 1, "una sola transacción");
  assert.deepEqual(txnCalls[0], [{ text: "DELETE FROM tasks", params: [] }, { text: "INSERT INTO tasks VALUES ($1)", params: ["x"] }]);
});

// ---------------------------------------------------------------- entorno de Vercel (variables con prefijo)

import { DATABASE_URL_NAMES, vercelEnv } from "../../server/src/config/vercel-env.js";

test("vercelEnv encuentra la cadena de conexión aunque la integración le ponga prefijo (TASKFLOW_DATABASE_URL)", () => {
  const env = vercelEnv({ TASKFLOW_DATABASE_URL: URL_OK });
  assert.equal(env.DATABASE_URL, URL_OK);
  assert.equal(parseEnv(env).databaseUrl, URL_OK);
});

test("vercelEnv respeta la prioridad: DATABASE_URL explícita gana a las demás", () => {
  const other = "postgres://otro:x@host/db";
  assert.equal(vercelEnv({ DATABASE_URL: other, TASKFLOW_DATABASE_URL: URL_OK }).DATABASE_URL, other);
  assert.equal(vercelEnv({ TASKFLOW_DATABASE_URL: URL_OK, POSTGRES_URL: other }).DATABASE_URL, URL_OK);
  assert.equal(vercelEnv({ POSTGRES_URL: other }).DATABASE_URL, other);
  assert.deepEqual([...DATABASE_URL_NAMES], ["DATABASE_URL", "TASKFLOW_DATABASE_URL", "TASKFLOW_POSTGRES_URL", "POSTGRES_URL"]);
});

test("vercelEnv ignora variables vacías o de espacios y, sin ninguna, deja la memoria", () => {
  assert.equal(vercelEnv({ DATABASE_URL: "  ", TASKFLOW_DATABASE_URL: URL_OK }).DATABASE_URL, URL_OK);
  const none = vercelEnv({});
  assert.equal("DATABASE_URL" in none, false);
  assert.equal(parseEnv(none).databaseUrl, null);
});

test("vercelEnv fija lo propio de una función: sin puerto, sin frontend, detrás de un proxy", () => {
  assert.deepEqual([vercelEnv({}).PORT, vercelEnv({}).SERVE_FRONTEND, vercelEnv({}).TRUST_PROXY], ["0", "false", "true"]);
  assert.equal(vercelEnv({ PORT: "8080", TRUST_PROXY: "2" }).PORT, "8080");
  assert.equal(vercelEnv({ TRUST_PROXY: "2" }).TRUST_PROXY, "2");
  assert.equal(vercelEnv({ SERVE_FRONTEND: "true" }).SERVE_FRONTEND, "false", "el frontend nunca lo sirve la función");
});

test("createRepository con DATABASE_URL migra, informa y devuelve un repositorio que guarda de verdad (conexión inyectada)", async () => {
  const { db, close } = await createTestDb();
  const lines = [];
  const logger = { info: (msg, fields) => lines.push([msg, fields]), warn() {}, error() {}, debug() {} };
  let receivedUrl = "";
  const repository = await createRepository({ databaseUrl: "postgresql://u:p@host/db" }, logger, {
    connect: async (url) => {
      receivedUrl = url;
      return db;
    },
  });
  assert.equal(receivedUrl, "postgresql://u:p@host/db");
  assert.deepEqual(lines, [["storage_ready", { driver: "postgres", persistent: true, migrationsApplied: [1] }]]);
  assert.ok(!JSON.stringify(lines).includes("p@host"), "el log nunca lleva la cadena de conexión");
  assert.deepEqual(await repository.findAll(), []);
  await close();
});
