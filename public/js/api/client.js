// Capa de red del cliente: el ÚNICO módulo que habla con el servidor. Traduce los fallos de la red (sin conexión,
// tiempo agotado, errores 4xx y 5xx) a un único tipo de error que la interfaz sabe mostrar.
// `fetch` se recibe inyectado para poder probar todos los escenarios sin red real.

/** Prefijo de la API; se puede cambiar con <meta name="api-base-url">. */
export const DEFAULT_BASE_URL = "/api/v1";
/** Tiempo máximo de espera por petición. Sin límite, una caída del servidor dejaría la interfaz cargando para siempre. */
export const DEFAULT_TIMEOUT_MS = 8000;

/**
 * Error de la capa de red.
 * `status` es el código HTTP, o 0 si ni siquiera hubo respuesta (sin conexión o tiempo agotado).
 */
export class ApiError extends Error {
  /**
   * @param {string} message Texto ya apto para enseñar al usuario.
   * @param {object} info
   * @param {number} info.status
   * @param {string} info.code Código estable para decidir qué hacer (por ejemplo NOT_FOUND, NETWORK_ERROR).
   * @param {Array<{ field: string, message: string }>} [info.details]
   */
  constructor(message, { status, code, details = [] }) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Un fallo temporal (sin conexión, tiempo agotado o error del servidor): tiene sentido reintentar. */
  get retryable() {
    return this.status === 0 || this.status >= 500 || this.status === 429;
  }
}

const MESSAGES = {
  NETWORK_ERROR: "No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.",
  TIMEOUT: "El servidor tarda demasiado en responder. Inténtalo de nuevo en unos instantes.",
  SERVER_ERROR: "El servidor ha tenido un problema. Inténtalo de nuevo en unos minutos.",
  RATE_LIMITED: "Demasiadas peticiones seguidas. Espera un momento e inténtalo de nuevo.",
  INVALID_RESPONSE: "El servidor ha enviado una respuesta que no se entiende.",
  GENERIC_CLIENT: "No se pudo completar la operación.",
};

/**
 * @param {object} [options]
 * @param {string} [options.baseUrl]
 * @param {typeof fetch} [options.fetch] Por defecto, el `fetch` del navegador.
 * @param {number} [options.timeoutMs]
 */
export function createApiClient({ baseUrl = DEFAULT_BASE_URL, fetch: fetchFn = (...args) => globalThis.fetch(...args), timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const root = baseUrl.replace(/\/+$/, "");

  /**
   * @param {string} method
   * @param {string} path
   * @param {unknown} [body]
   * @returns {Promise<unknown>} El cuerpo ya interpretado, o `undefined` si la respuesta no trae cuerpo (204).
   */
  async function request(method, path, body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    /** @type {Response} */
    let response;
    try {
      response = await fetchFn(`${root}${path}`, {
        method,
        headers: body === undefined ? { Accept: "application/json" } : { Accept: "application/json", "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (error) {
      const aborted = error instanceof Error && error.name === "AbortError";
      const code = aborted ? "TIMEOUT" : "NETWORK_ERROR";
      throw new ApiError(MESSAGES[code], { status: 0, code });
    } finally {
      clearTimeout(timer);
    }

    if (response.status === 204) return undefined;

    /** @type {any} */
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!response.ok) {
      const code = typeof payload?.error?.code === "string" ? payload.error.code : "HTTP_ERROR";
      let message;
      if (response.status === 429) message = MESSAGES.RATE_LIMITED;
      else if (response.status >= 500) message = MESSAGES.SERVER_ERROR; // nunca se enseña al usuario lo que diga un 5xx
      else if (typeof payload?.error?.message === "string") message = payload.error.message;
      else message = MESSAGES.GENERIC_CLIENT;
      const details = Array.isArray(payload?.error?.details) ? payload.error.details : [];
      throw new ApiError(message, { status: response.status, code, details });
    }

    if (payload === null) throw new ApiError(MESSAGES.INVALID_RESPONSE, { status: response.status, code: "INVALID_RESPONSE" });
    return payload;
  }

  return {
    /** @returns {Promise<unknown[]>} Los datos SIN validar (la red es entrada no fiable): los valida quien los usa. */
    async listTasks() {
      const data = await request("GET", "/tasks");
      if (!Array.isArray(data)) throw new ApiError(MESSAGES.INVALID_RESPONSE, { status: 200, code: "INVALID_RESPONSE" });
      return data;
    },

    /** @param {Record<string, unknown>} task @returns {Promise<unknown>} */
    createTask: (task) => request("POST", "/tasks", task),

    /** @param {string} id @param {Record<string, unknown>} changes @returns {Promise<unknown>} */
    updateTask: (id, changes) => request("PATCH", `/tasks/${encodeURIComponent(id)}`, changes),

    /** @param {string} id @returns {Promise<void>} */
    async deleteTask(id) {
      await request("DELETE", `/tasks/${encodeURIComponent(id)}`);
    },

    /** Arranca el cronómetro de una tarea. @param {string} id @returns {Promise<unknown>} */
    startTimer: (id) => request("POST", `/tasks/${encodeURIComponent(id)}/timer/start`),

    /** Detiene el cronómetro y suma el tiempo. @param {string} id @returns {Promise<unknown>} */
    stopTimer: (id) => request("POST", `/tasks/${encodeURIComponent(id)}/timer/stop`),

    /**
     * Importa tareas (JSON o CSV). @param {{ mode: "merge" | "replace", format: "json" | "csv", data: unknown }} payload
     * @returns {Promise<{ imported: number, mode: string }>}
     */
    async importTasks(payload) {
      const result = /** @type {any} */ (await request("POST", "/tasks/import", payload));
      if (typeof result?.imported !== "number") throw new ApiError(MESSAGES.INVALID_RESPONSE, { status: 200, code: "INVALID_RESPONSE" });
      return result;
    },

    /**
     * Informe de estadísticas (los datos se validan en quien los dibuja). Los filtros vacíos no se envían.
     * @param {Record<string, string | undefined>} [filters] priority, label, assignee, from, to
     * @returns {Promise<any>}
     */
    getStats(filters = {}) {
      const query = new URLSearchParams();
      for (const [name, value] of Object.entries(filters)) if (typeof value === "string" && value !== "") query.set(name, value);
      const text = query.toString(); // (no se usa `size`: no existe en navegadores algo antiguos)
      return request("GET", text === "" ? "/stats" : `/stats?${text}`);
    },

    /** Borra todas las completadas en una sola petición. @returns {Promise<void>} */
    async clearCompleted() {
      await request("DELETE", "/tasks?completed=true");
    },
  };
}

/** @typedef {ReturnType<typeof createApiClient>} ApiClient */
