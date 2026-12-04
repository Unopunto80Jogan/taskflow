// Guardas HTTP pequeñas y reutilizables.

/** 404 en JSON para rutas de la API que no existen (para el resto de rutas, ver `notFound`). @param {import("express").Request} req @param {import("express").Response} res */
export function apiNotFound(req, res) {
  res.status(404).json({ error: { code: "ROUTE_NOT_FOUND", message: `No existe la ruta ${req.method} ${req.originalUrl}.` } });
}

/** 404 genérico para cualquier otra ruta (por ejemplo, un archivo estático que no existe). @param {import("express").Request} _req @param {import("express").Response} res */
export function notFound(_req, res) {
  res.status(404).type("text/plain").send("Not Found");
}

/**
 * Exige `Content-Type: application/json` cuando la petición trae cuerpo. Sin esta guarda, un cuerpo de otro tipo
 * se ignoraría en silencio y el error que vería el cliente ("falta el título") sería engañoso.
 * @param {import("express").Request} req @param {import("express").Response} res @param {import("express").NextFunction} next
 */
export function requireJson(req, res, next) {
  if (!["POST", "PUT", "PATCH"].includes(req.method)) return next();
  const hasBody = Number(req.get("content-length") ?? 0) > 0 || req.get("transfer-encoding") !== undefined;
  if (hasBody && !req.is("application/json")) {
    return res.status(415).json({ error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "El Content-Type debe ser application/json." } });
  }
  return next();
}

/** Las respuestas de la API son dinámicas: nunca deben guardarse en cachés. @param {import("express").Request} _req @param {import("express").Response} res @param {import("express").NextFunction} next */
export function noStore(_req, res, next) {
  res.set("Cache-Control", "no-store");
  next();
}
