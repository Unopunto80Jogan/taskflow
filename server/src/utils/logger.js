// Logger estructurado: una línea de JSON por evento (formato que entienden Docker, Vercel, Datadog, Loki...).
// Regla de seguridad: aquí SÍ se escriben las trazas de los errores, para quien opera el servidor;
// jamás se envían al cliente (lo garantiza el middleware de errores).

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

/**
 * @typedef {object} Logger
 * @property {(msg: string, fields?: Record<string, unknown>) => void} debug
 * @property {(msg: string, fields?: Record<string, unknown>) => void} info
 * @property {(msg: string, fields?: Record<string, unknown>) => void} warn
 * @property {(msg: string, fields?: Record<string, unknown>) => void} error
 */

/**
 * Convierte cualquier valor lanzado en un objeto serializable.
 * @param {unknown} err
 */
export function serializeError(err) {
  if (err instanceof Error) return { name: err.name, message: err.message, stack: err.stack };
  return { name: "NonError", message: String(err) };
}

/**
 * @param {object} [options]
 * @param {keyof typeof LEVELS} [options.level] Nivel mínimo que se escribe.
 * @param {{ write: (chunk: string) => unknown }} [options.stream] Destino de debug, info y warn (por defecto, la salida estándar).
 * @param {{ write: (chunk: string) => unknown }} [options.errorStream] Destino de los errores (por defecto, stderr: lo mismo que hace console.error).
 * @param {() => Date} [options.clock] Reloj inyectable para tests.
 * @returns {Logger}
 */
export function createLogger({ level = "info", stream = process.stdout, errorStream = process.stderr, clock = () => new Date() } = {}) {
  const threshold = LEVELS[level] ?? LEVELS.info;
  /** @param {"debug" | "info" | "warn" | "error"} name */
  const emit = (name) => (/** @type {string} */ msg, /** @type {Record<string, unknown>} */ fields = {}) => {
    if (LEVELS[name] < threshold) return;
    const line = `${JSON.stringify({ time: clock().toISOString(), level: name, msg, ...fields })}\n`;
    (name === "error" ? errorStream : stream).write(line);
  };
  return { debug: emit("debug"), info: emit("info"), warn: emit("warn"), error: emit("error") };
}

/** Logger que no escribe nada (tests). */
export const silentLogger = createLogger({ level: "silent" });
