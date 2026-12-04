// Identificador de petición: permite seguir UNA petición a través de los logs, del cliente y de otros servicios.
import { randomUUID } from "node:crypto";

// Solo se acepta el identificador del cliente si es corto y "seguro" (evita inyectar saltos de línea o
// contenido arbitrario en los logs).
const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * @param {object} [deps]
 * @param {() => string} [deps.generateId]
 * @returns {import("express").RequestHandler}
 */
export function requestId({ generateId = randomUUID } = {}) {
  return (req, res, next) => {
    const incoming = req.get("x-request-id");
    const id = incoming && SAFE_ID.test(incoming) ? incoming : generateId();
    res.locals.requestId = id;
    res.set("X-Request-Id", id);
    next();
  };
}
