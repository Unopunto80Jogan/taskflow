// Ejecutor de migraciones. Es idempotente (se puede llamar en cada arranque) y seguro frente a arranques simultáneos:
// en una plataforma serverless varias instancias pueden arrancar a la vez, y cada migración se aplica dentro de UNA
// transacción que empieza con un bloqueo de asesoramiento (`pg_advisory_xact_lock`). La segunda instancia espera a
// la primera y, cuando entra, la migración ya figura como aplicada y no hace nada.
import { MIGRATIONS } from "./migrations.js";

/**
 * Contrato mínimo de acceso a la base de datos (lo implementan los adaptadores de `db/`):
 *   query(text, params)  → filas (array de objetos)
 *   batch(statements)    → ejecuta varias sentencias en UNA transacción (todo o nada)
 * @typedef {{ text: string, params?: unknown[] }} Statement
 * @typedef {object} Db
 * @property {(text: string, params?: unknown[]) => Promise<Array<Record<string, any>>>} query
 * @property {(statements: Statement[]) => Promise<void>} batch
 */

/** Número arbitrario y fijo que identifica el bloqueo de migraciones de TaskFlow. */
const LOCK_KEY = 727_274;
const LOCK = { text: "SELECT pg_advisory_xact_lock($1)", params: [LOCK_KEY] };

/**
 * Aplica las migraciones pendientes.
 * @param {Db} db
 * @param {{ migrations?: import("./migrations.js").Migration[], now?: () => number }} [options]
 * @returns {Promise<number[]>} Versiones que se aplicaron en esta llamada.
 */
export async function migrate(db, { migrations = MIGRATIONS, now = Date.now } = {}) {
  assertOrdered(migrations);
  await db.batch([
    LOCK,
    { text: "CREATE TABLE IF NOT EXISTS schema_migrations (version integer PRIMARY KEY, name text NOT NULL, applied_at bigint NOT NULL)" },
  ]);
  const applied = new Set((await db.query("SELECT version FROM schema_migrations")).map((row) => Number(row.version)));
  /** @type {number[]} */
  const done = [];
  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    await db.batch([
      LOCK,
      // Si otra instancia la aplicó mientras esperábamos el bloqueo, las sentencias se repiten sin efecto porque TODAS
      // son idempotentes (IF NOT EXISTS): es la regla de oro de estas migraciones.
      ...migration.statements.map((text) => ({ text })),
      { text: "INSERT INTO schema_migrations (version, name, applied_at) VALUES ($1, $2, $3) ON CONFLICT (version) DO NOTHING", params: [migration.version, migration.name, now()] },
    ]);
    done.push(migration.version);
  }
  return done;
}

/**
 * Las versiones deben ser enteros positivos, únicos y crecientes: una lista desordenada aplicaría cambios de esquema
 * en un orden que nadie probó.
 * @param {import("./migrations.js").Migration[]} migrations
 */
function assertOrdered(migrations) {
  let previous = 0;
  for (const { version } of migrations) {
    if (!Number.isInteger(version) || version <= previous) throw new Error(`Las migraciones deben tener versiones enteras y crecientes (fallo en la ${version}).`);
    previous = version;
  }
}

