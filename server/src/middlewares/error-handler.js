// Manejo global de excepciones. En Express (y en Node) un error no capturado puede tirar el proceso o dejar la
// petición colgada; este middleware final de 4 parámetros es la red de seguridad.
//
// Mapeo semántico: los errores del CLIENTE se traducen a 4xx con un mensaje útil; cualquier otro fallo es un
// 500 con un mensaje GENÉRICO. La traza completa va solo al log del servidor, nunca a la respuesta
// (no se filtran detalles técnicos sensibles: rutas, versiones, consultas...).
import { CONFLICT, INVALID_DATES, NOT_FOUND } from "../services/task.service.js";
import { serializeError } from "../utils/logger.js";

/**
 * @param {import("../utils/logger.js").Logger} logger
 * @returns {import("express").ErrorRequestHandler}
 */
export function errorHandler(logger) {
  return (err, req, res, next) => {
    // Si ya se empezó a enviar la respuesta no se puede cambiar el estado: se delega en Express, que cierra la conexión.
    if (res.headersSent) return next(err);

    const error = /** @type {{ message?: string, type?: string, status?: number }} */ (err ?? {});

    if (error.message === NOT_FOUND) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "El recurso solicitado no existe." } });
    }
    if (error.message === CONFLICT) {
      return res.status(409).json({ error: { code: "CONFLICT", message: "La operación no es posible en el estado actual de la tarea." } });
    }
    if (error.message === INVALID_DATES) {
      return res.status(400).json({
        error: { code: "VALIDATION_ERROR", message: "Los datos enviados no son válidos.", details: [{ field: "dueDate", message: "La fecha límite no puede ser anterior a la fecha de inicio." }] },
      });
    }
    // Errores del analizador de cuerpos (express.json): JSON mal formado, cuerpo demasiado grande...
    if (error.type === "entity.parse.failed") {
      return res.status(400).json({ error: { code: "INVALID_JSON", message: "El cuerpo de la petición no es un JSON válido." } });
    }
    if (error.type === "entity.too.large") {
      return res.status(413).json({ error: { code: "PAYLOAD_TOO_LARGE", message: "El cuerpo de la petición es demasiado grande." } });
    }

    // Otros errores del CLIENTE que detecta Express o Node por su cuenta (por ejemplo, una URL mal codificada como
    // /tasks/%E0%A4%A) traen su propio estado 4xx. Son un fallo de quien llama, nunca un "error interno".
    const clientStatus = error.status ?? /** @type {{ statusCode?: number }} */ (error).statusCode;
    if (Number.isInteger(clientStatus) && /** @type {number} */ (clientStatus) >= 400 && /** @type {number} */ (clientStatus) < 500) {
      return res.status(/** @type {number} */ (clientStatus)).json({ error: { code: "BAD_REQUEST", message: "La petición no es válida." } });
    }

    logger.error("unhandled_error", { requestId: res.locals.requestId, method: req.method, url: req.originalUrl, err: serializeError(err) });
    // El logger escribe el error en stderr (equivale a console.error(err), pero estructurado y con el id de la petición).
    return res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Error interno del servidor" } });
  };
}
