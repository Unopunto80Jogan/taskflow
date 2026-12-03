// Cabeceras de seguridad. La fuente de verdad es `vercel.json` (las mismas que se aplican en producción);
// así el servidor local o en contenedor se comporta igual que el despliegue y no hay dos listas que se desincronicen.
import { readFileSync } from "node:fs";

/**
 * @param {Record<string, string>} headers
 * @returns {import("express").RequestHandler}
 */
export function securityHeaders(headers) {
  const entries = Object.entries(headers);
  return (_req, res, next) => {
    for (const [name, value] of entries) res.setHeader(name, value);
    next();
  };
}

/**
 * Lee las cabeceras globales (`source: "/(.*)"`) de un `vercel.json`. Si el archivo no existe o no se puede
 * interpretar, devuelve un objeto vacío (el servidor sigue funcionando, solo sin esas cabeceras) y lo comunica.
 * @param {string} path
 * @param {{ warn?: (message: string) => void }} [reporter]
 * @returns {Record<string, string>}
 */
export function loadSecurityHeaders(path, reporter = {}) {
  try {
    const config = JSON.parse(readFileSync(path, "utf8"));
    const rule = (config.headers ?? []).find((/** @type {{ source: string }} */ h) => h.source === "/(.*)");
    return Object.fromEntries((rule?.headers ?? []).map((/** @type {{ key: string, value: string }} */ h) => [h.key, h.value]));
  } catch (error) {
    reporter.warn?.(`No se pudieron cargar las cabeceras de seguridad de ${path}: ${error instanceof Error ? error.message : error}`);
    return {};
  }
}
