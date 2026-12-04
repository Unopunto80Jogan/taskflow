// Variables de entorno de una función de Vercel, traducidas a las que espera la configuración del servidor.
//
// La integración de Neon de Vercel crea las variables con un PREFIJO que depende del nombre que se le dio al
// almacén (aquí `TASKFLOW_DATABASE_URL`, no `DATABASE_URL`). Si el servidor solo mirase `DATABASE_URL`, no la
// encontraría y guardaría las tareas en memoria SIN AVISAR. Por eso el adaptador acepta las dos y se anuncia en
// `/api/v1/health` (campo `storage`) qué almacenamiento se está usando.

/** Variables con las que la integración puede publicar la cadena de conexión, de mayor a menor prioridad. */
export const DATABASE_URL_NAMES = Object.freeze(["DATABASE_URL", "TASKFLOW_DATABASE_URL", "TASKFLOW_POSTGRES_URL", "POSTGRES_URL"]);

/**
 * @param {Record<string, string | undefined>} env
 * @returns {Record<string, string | undefined>}
 */
export function vercelEnv(env) {
  const databaseUrl = DATABASE_URL_NAMES.map((name) => env[name]?.trim()).find(Boolean);
  return {
    ...env,
    PORT: env.PORT ?? "0", // las funciones no escuchan en un puerto
    SERVE_FRONTEND: "false", // el frontend lo sirve Vercel como archivos estáticos
    TRUST_PROXY: env.TRUST_PROXY ?? "true", // detrás del proxy de Vercel: el límite de peticiones ve la IP real
    ...(databaseUrl ? { DATABASE_URL: databaseUrl } : {}),
  };
}
