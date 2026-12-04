// Configuración del servidor (12-Factor App, factor III: la configuración vive en el entorno).
// Nada de valores "hardcodeados": todo lo que varía entre desarrollo, pruebas y producción llega por variables
// de entorno. Si falta algo vital, el servidor SE NIEGA A ARRANCAR en lugar de fallar más tarde de forma confusa.
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

/** Carpeta `server/`. */
export const SERVER_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
/** Raíz del repositorio (donde viven `public/` y `vercel.json`). */
export const REPO_ROOT = resolve(SERVER_ROOT, "..");

const NODE_ENVS = ["development", "test", "production"];
const LOG_LEVELS = ["debug", "info", "warn", "error", "silent"];

/**
 * @typedef {object} Config
 * @property {number} port Puerto de escucha (0 = el sistema elige uno libre; útil en tests).
 * @property {string} host Interfaz de red. Por defecto solo local; en contenedores se usa 0.0.0.0.
 * @property {"development" | "test" | "production"} nodeEnv
 * @property {readonly string[]} corsOrigins Orígenes autorizados (vacío = CORS desactivado, solo mismo origen).
 * @property {"debug" | "info" | "warn" | "error" | "silent"} logLevel
 * @property {boolean} serveFrontend Si se sirve también la carpeta `public/` (un solo proceso, un solo origen).
 * @property {string} publicDir Carpeta del frontend.
 * @property {number} rateLimitMax Peticiones permitidas por ventana y cliente.
 * @property {number} rateLimitWindowMs Duración de la ventana, en milisegundos.
 * @property {boolean | number} trustProxy Valor de `trust proxy` de Express (necesario detrás de un balanceador).
 * @property {number} shutdownTimeoutMs Tiempo máximo para cerrar conexiones al apagar.
 * @property {string | null} databaseUrl Cadena de conexión de Postgres, o null para guardar en memoria. Contiene una
 * CONTRASEÑA: nunca se registra, ni se incluye en mensajes de error.
 */

/**
 * @param {string | undefined} value
 * @param {boolean} fallback
 * @param {string} name
 */
function parseBoolean(value, fallback, name) {
  if (value === undefined || value.trim() === "") return fallback;
  const v = value.trim().toLowerCase();
  if (["true", "1", "yes"].includes(v)) return true;
  if (["false", "0", "no"].includes(v)) return false;
  throw new Error(`${name} debe ser true o false (recibido: ${value})`);
}

/**
 * @param {string | undefined} value
 * @param {number} fallback
 * @param {string} name
 */
function parsePositiveInt(value, fallback, name) {
  if (value === undefined || value.trim() === "") return fallback;
  // Solo dígitos: Number() aceptaría cosas como "1e3" o "0x10", demasiado creativas para una configuración.
  const n = Number(value);
  if (!/^\d+$/.test(value.trim()) || !Number.isSafeInteger(n) || n < 1) throw new Error(`${name} debe ser un entero positivo (recibido: ${value})`);
  return n;
}

/**
 * La cadena de conexión es un secreto: si no es válida, el mensaje de error NO repite su valor.
 * @param {string | undefined} value
 * @returns {string | null}
 */
function parseDatabaseUrl(value) {
  const raw = value?.trim();
  if (!raw) return null;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("DATABASE_URL no es una URL válida (el valor no se muestra porque contiene una contraseña)");
  }
  if (!["postgres:", "postgresql:"].includes(parsed.protocol) || !parsed.hostname) {
    throw new Error("DATABASE_URL debe empezar por postgres:// o postgresql:// e incluir el servidor (el valor no se muestra porque contiene una contraseña)");
  }
  return raw;
}

/**
 * Valida y normaliza un objeto de variables de entorno. Es una función pura: no lee archivos ni toca `process`.
 * @param {Record<string, string | undefined>} env
 * @returns {Readonly<Config>}
 */
export function parseEnv(env) {
  if (env.PORT === undefined || String(env.PORT).trim() === "") throw new Error("El puerto no está definido");
  const port = Number(env.PORT);
  if (!/^\d+$/.test(String(env.PORT).trim()) || port > 65535) throw new Error(`El puerto no es válido: ${env.PORT}`);

  const nodeEnv = (env.NODE_ENV ?? "development").trim();
  if (!NODE_ENVS.includes(nodeEnv)) throw new Error(`NODE_ENV debe ser uno de ${NODE_ENVS.join(", ")} (recibido: ${nodeEnv})`);

  const logLevel = (env.LOG_LEVEL ?? "info").trim();
  if (!LOG_LEVELS.includes(logLevel)) throw new Error(`LOG_LEVEL debe ser uno de ${LOG_LEVELS.join(", ")} (recibido: ${logLevel})`);

  const corsOrigins = (env.CORS_ORIGIN ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean)
    .map((origin) => {
      // Se admiten orígenes explícitos. El comodín "*" se rechaza a propósito: abrir la API a cualquier web es una decisión que debe ser consciente.
      let parsed;
      try {
        parsed = new URL(origin);
      } catch {
        throw new Error(`CORS_ORIGIN contiene un origen no válido: ${origin}`);
      }
      if (parsed.origin !== origin) throw new Error(`CORS_ORIGIN debe contener solo orígenes (esquema, host y puerto), sin ruta: ${origin}`);
      return origin;
    });

  /** @type {boolean | number} */
  let trustProxy = false;
  const rawProxy = env.TRUST_PROXY?.trim();
  if (rawProxy) {
    if (/^\d+$/.test(rawProxy)) trustProxy = Number(rawProxy);
    else trustProxy = parseBoolean(rawProxy, false, "TRUST_PROXY");
  }

  return Object.freeze({
    port,
    host: (env.HOST ?? "127.0.0.1").trim() || "127.0.0.1",
    nodeEnv: /** @type {Config["nodeEnv"]} */ (nodeEnv),
    corsOrigins: Object.freeze(corsOrigins),
    logLevel: /** @type {Config["logLevel"]} */ (logLevel),
    serveFrontend: parseBoolean(env.SERVE_FRONTEND, true, "SERVE_FRONTEND"),
    publicDir: resolve(env.PUBLIC_DIR?.trim() || resolve(REPO_ROOT, "public")),
    rateLimitMax: parsePositiveInt(env.RATE_LIMIT_MAX, 100, "RATE_LIMIT_MAX"),
    rateLimitWindowMs: parsePositiveInt(env.RATE_LIMIT_WINDOW_MS, 60_000, "RATE_LIMIT_WINDOW_MS"),
    trustProxy,
    shutdownTimeoutMs: parsePositiveInt(env.SHUTDOWN_TIMEOUT_MS, 10_000, "SHUTDOWN_TIMEOUT_MS"),
    databaseUrl: parseDatabaseUrl(env.DATABASE_URL),
  });
}

/**
 * Carga el archivo `.env` (si existe) y valida la configuración. Las variables ya definidas en el entorno real
 * tienen prioridad sobre el archivo (así un despliegue puede sobrescribir lo que haya en `.env`).
 * @param {object} [options]
 * @param {Record<string, string | undefined>} [options.env] Entorno de destino (por defecto `process.env`).
 * @param {string} [options.envFile] Ruta del archivo `.env` (por defecto, la variable ENV_FILE o `server/.env`).
 * @returns {Readonly<Config>}
 */
export function loadConfig({ env = process.env, envFile = env.ENV_FILE ?? resolve(SERVER_ROOT, ".env") } = {}) {
  dotenv.config({ path: envFile, processEnv: env, quiet: true });
  return parseEnv(env);
}
