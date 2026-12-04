// Adaptador de Neon (Postgres sin servidor) para la interfaz `Db`. Usa el driver HTTP de Neon, que NO mantiene
// conexiones abiertas: cada consulta es una petición. Es lo adecuado para funciones serverless (Vercel), donde una
// conexión TCP por instancia agotaría rápidamente el límite de conexiones de la base de datos.
//
// El driver se importa de forma DIFERIDA: quien trabaja con el repositorio en memoria (tests, desarrollo) nunca carga
// esta dependencia.

/** @typedef {import("./migrate.js").Db} Db */

/**
 * @param {string} connectionString Cadena de conexión (una contraseña: nunca se registra ni se muestra).
 * @param {{ loadDriver?: () => Promise<{ neon: (url: string) => any }> }} [options] `loadDriver` permite probar el adaptador sin red.
 * @returns {Promise<Db>}
 */
export async function createNeonDb(connectionString, { loadDriver = () => import("@neondatabase/serverless") } = {}) {
  const { neon } = await loadDriver();
  const sql = neon(connectionString);

  return {
    async query(text, params = []) {
      return /** @type {Array<Record<string, any>>} */ (await sql.query(text, params));
    },

    async batch(statements) {
      // `transaction` envía todas las sentencias juntas y las ejecuta en una sola transacción
      await sql.transaction((/** @type {any} */ txn) => statements.map(({ text, params = [] }) => txn.query(text, params)));
    },
  };
}
