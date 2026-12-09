// Elección del almacenamiento al arrancar: con `DATABASE_URL` se usa Postgres (Neon); sin ella, la memoria.
// Es el ÚNICO lugar que conoce las dos implementaciones; el resto de la aplicación solo ve el contrato de repositorio.
import { createNeonDb } from "../db/neon.js";
import { migrate } from "../db/migrate.js";
import { createMemoryTaskRepository } from "./memory.repository.js";
import { createPostgresTaskRepository } from "./postgres.repository.js";

/** @typedef {ReturnType<typeof createMemoryTaskRepository>} TaskRepository */

/**
 * Construye el repositorio según la configuración. Con Postgres, aplica las migraciones pendientes antes de devolverlo.
 * @param {{ databaseUrl: string | null }} config
 * @param {import("../utils/logger.js").Logger} logger
 * @returns {Promise<TaskRepository>}
 * @param {{ connect?: (url: string) => Promise<import("../db/migrate.js").Db> }} [deps] `connect` permite probar el camino de PostgreSQL sin red.
 */
export async function createRepository(config, logger, { connect = createNeonDb } = {}) {
  if (!config.databaseUrl) {
    logger.info("storage_ready", { driver: "memory", persistent: false });
    return createMemoryTaskRepository();
  }
  const db = await connect(config.databaseUrl);
  const applied = await migrate(db);
  logger.info("storage_ready", { driver: "postgres", persistent: true, migrationsApplied: applied });
  return /** @type {TaskRepository} */ (/** @type {unknown} */ (createPostgresTaskRepository(db)));
}

/**
 * Repositorio que se inicializa en la PRIMERA operación en lugar de al cargar el módulo. Es lo que necesita una función
 * serverless: no hay un «arranque» donde esperar, y si la base de datos no responde en un momento dado, el siguiente
 * intento vuelve a probar (un fallo no queda guardado para siempre).
 * @param {() => Promise<TaskRepository>} init
 * @returns {TaskRepository}
 */
export function createLazyRepository(init) {
  /** @type {Promise<TaskRepository> | null} */
  let ready = null;
  const get = () => {
    ready ??= init().catch((error) => {
      ready = null;
      throw error;
    });
    return ready;
  };
  return {
    findAll: async () => (await get()).findAll(),
    findById: async (id) => (await get()).findById(id),
    insert: async (task) => (await get()).insert(task),
    update: async (task) => (await get()).update(task),
    delete: async (id) => (await get()).delete(id),
    deleteCompleted: async () => (await get()).deleteCompleted(),
    replaceAll: async (tasks) => (await get()).replaceAll(tasks),
  };
}
