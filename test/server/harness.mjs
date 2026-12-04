// Arnés de los tests del servidor: levanta la aplicación REAL en un puerto libre y la consulta por HTTP.
// No es un test (no termina en .test.js); lo importan los demás.
import { request as httpRequest } from "node:http";
import { startServer } from "../../server/src/index.js";
import { parseEnv } from "../../server/src/config/env.js";
import { createTaskService } from "../../server/src/services/task.service.js";
import { createLogger } from "../../server/src/utils/logger.js";

/**
 * Configuración de pruebas: puerto 0 (el sistema elige uno libre), sin frontend y sin CORS salvo que se pida.
 * @param {Record<string, string>} [overrides] Variables de entorno a sobrescribir.
 */
export function testConfig(overrides = {}) {
  return parseEnv({ PORT: "0", NODE_ENV: "test", SERVE_FRONTEND: "false", LOG_LEVEL: "debug", ...overrides });
}

/** Logger que guarda las líneas en memoria para poder inspeccionarlas. */
export function memoryLogger() {
  /** @type {string[]} */ const out = [];
  /** @type {string[]} */ const err = [];
  const logger = createLogger({ level: "debug", stream: { write: (c) => out.push(c) }, errorStream: { write: (c) => err.push(c) } });
  const parse = (/** @type {string[]} */ lines) => lines.map((l) => JSON.parse(l));
  return { logger, lines: () => parse(out), errors: () => parse(err) };
}

/**
 * @param {object} [options]
 * @param {Record<string, string>} [options.env]
 * @param {ReturnType<typeof import("../../server/src/services/task.service.js").createTaskService>} [options.taskService]
 * @param {import("../../server/src/utils/logger.js").Logger} [options.logger]
 * @param {Record<string, string>} [options.securityHeaders]
 */
export async function startTestServer({ env = {}, taskService = createTaskService(), logger, securityHeaders } = {}) {
  const memory = memoryLogger();
  const running = await startServer({ config: testConfig(env), logger: logger ?? memory.logger, taskService, securityHeaders });
  const baseUrl = `http://127.0.0.1:${running.port}`;

  /**
   * Petición con `fetch`. Si `body` es un objeto se envía como JSON; si es una cadena, tal cual.
   * @param {string} method
   * @param {string} path
   * @param {unknown} [body]
   * @param {Record<string, string>} [headers]
   */
  async function call(method, path, body, headers = {}) {
    const init = /** @type {RequestInit} */ ({ method, headers: { ...headers } });
    if (body !== undefined) {
      if (typeof body === "string") init.body = body;
      else {
        init.body = JSON.stringify(body);
        /** @type {Record<string, string>} */ (init.headers)["Content-Type"] ??= "application/json";
      }
    }
    const res = await fetch(`${baseUrl}${path}`, init);
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* no era JSON */
    }
    return { status: res.status, headers: res.headers, text, json };
  }

  return { ...running, baseUrl, call, memory, close: () => running.shutdown("test") };
}

/**
 * Petición HTTP "en crudo" (sin que el cliente normalice la ruta). Sirve para probar rutas con `..` o caracteres raros.
 * @param {string} baseUrl
 * @param {string} rawPath
 * @returns {Promise<{ status: number, body: string }>}
 */
export function rawGet(baseUrl, rawPath) {
  const { hostname, port } = new URL(baseUrl);
  return new Promise((resolve, reject) => {
    const req = httpRequest({ hostname, port, path: rawPath, method: "GET" }, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => resolve({ status: /** @type {number} */ (res.statusCode), body }));
    });
    req.on("error", reject);
    req.end();
  });
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
