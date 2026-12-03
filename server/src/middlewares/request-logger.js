// Middleware de auditoría: registra cada petición cuando TERMINA (no cuando empieza), con su estado y duración.
// Es el "loggerAcademico" del enunciado, con salida estructurada (JSON) y el identificador de petición.
import { performance } from "node:perf_hooks";

/**
 * @param {import("../utils/logger.js").Logger} logger
 * @param {object} [deps]
 * @param {() => number} [deps.clock] Reloj en milisegundos (inyectable para tests).
 * @returns {import("express").RequestHandler}
 */
export function requestLogger(logger, { clock = () => performance.now() } = {}) {
  return (req, res, next) => {
    const start = clock();
    // `finish` se emite cuando Node ya entregó la respuesta al sistema operativo: ahí el estado y la duración son reales.
    res.on("finish", () => {
      const durationMs = Number((clock() - start).toFixed(2));
      const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";
      logger[level]("request", {
        requestId: res.locals.requestId,
        method: req.method,
        url: req.originalUrl,
        status: res.statusCode,
        durationMs,
      });
    });
    // Ceder el control es obligatorio: si se olvida, la petición queda colgada para siempre.
    next();
  };
}
