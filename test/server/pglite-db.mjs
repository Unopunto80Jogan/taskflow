// Base de datos de PRUEBA: PGlite es Postgres real compilado a WebAssembly. Se ejecuta en memoria, sin red ni
// instalación, así que los tests prueban el SQL de verdad (restricciones, tipos, transacciones) y no una imitación.
import { PGlite } from "@electric-sql/pglite";

/** @typedef {import("../../server/src/db/migrate.js").Db} Db */

/** @returns {Promise<{ db: Db, pg: PGlite, close: () => Promise<void> }>} */
export async function createTestDb() {
  const pg = new PGlite();
  await pg.waitReady;
  /** @type {Db} */
  const db = {
    async query(text, params = []) {
      return /** @type {Array<Record<string, any>>} */ ((await pg.query(text, params)).rows);
    },
    async batch(statements) {
      await pg.transaction(async (tx) => {
        for (const { text, params = [] } of statements) await tx.query(text, params);
      });
    },
  };
  return { db, pg, close: () => pg.close() };
}
