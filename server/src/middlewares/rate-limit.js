// Límite de peticiones por cliente (ventana fija). Protege la API de abusos y de bucles accidentales del cliente.
//
// Limitaciones conocidas y asumidas (documentadas en docs/adr): el contador vive en la memoria del proceso, así
// que con varias réplicas cada una cuenta por separado. Para un límite global habría que usar un almacén compartido
// (por ejemplo Redis).

const MAX_TRACKED_CLIENTS = 10_000;

/**
 * @param {object} options
 * @param {number} options.max Peticiones permitidas por ventana y cliente.
 * @param {number} options.windowMs Duración de la ventana, en ms.
 * @param {() => number} [options.now] Reloj inyectable.
 * @returns {import("express").RequestHandler}
 */
export function rateLimit({ max, windowMs, now = Date.now }) {
  /** @type {Map<string, { count: number, resetAt: number }>} */
  const clients = new Map();

  return (req, res, next) => {
    const current = now();
    // Acotado: si se acumulan muchos clientes, se purgan los vencidos (evita que el propio limitador consuma memoria sin fin).
    if (clients.size >= MAX_TRACKED_CLIENTS) {
      for (const [key, entry] of clients) if (entry.resetAt <= current) clients.delete(key);
    }

    const key = req.ip ?? "unknown";
    let entry = clients.get(key);
    if (!entry || entry.resetAt <= current) {
      entry = { count: 0, resetAt: current + windowMs };
      clients.set(key, entry);
    }
    entry.count += 1;

    const remaining = Math.max(0, max - entry.count);
    const resetSeconds = Math.max(0, Math.ceil((entry.resetAt - current) / 1000));
    res.set({ "RateLimit-Limit": String(max), "RateLimit-Remaining": String(remaining), "RateLimit-Reset": String(resetSeconds) });

    if (entry.count > max) {
      res.set("Retry-After", String(resetSeconds));
      return res.status(429).json({ error: { code: "RATE_LIMITED", message: "Demasiadas peticiones. Inténtalo de nuevo más tarde." } });
    }
    return next();
  };
}
