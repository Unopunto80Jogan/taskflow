#!/usr/bin/env node
/**
 * Servidor estático local que reproduce las cabeceras HTTP de producción (leídas de vercel.json).
 * Sirve para comprobar en un navegador real que la Content-Security-Policy no rompe la aplicación.
 *
 * Uso: npm run serve:prod        (http://localhost:3000)
 */
import http from "node:http";
import { createReadStream, readFileSync, statSync } from "node:fs";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

/**
 * Lee las cabeceras globales (`source: "/(.*)"`) de vercel.json.
 * @param {string} vercelJsonPath
 * @returns {Record<string, string>}
 */
export function loadHeaders(vercelJsonPath) {
  const config = JSON.parse(readFileSync(vercelJsonPath, "utf8"));
  const entry = (config.headers ?? []).find((h) => h.source === "/(.*)");
  return Object.fromEntries((entry?.headers ?? []).map((h) => [h.key, h.value]));
}

/**
 * @param {{ root: string, headers: Record<string, string> }} options
 * @returns {http.Server}
 */
export function createStaticServer({ root, headers }) {
  const base = resolve(root);
  return http.createServer((req, res) => {
    const send = (status, type, body) => {
      res.writeHead(status, { ...headers, "Content-Type": type });
      res.end(body);
    };
    try {
      const pathname = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
      if (pathname.includes("\0")) return send(400, "text/plain; charset=utf-8", "Petición inválida");
      const target = resolve(base, "." + (pathname.endsWith("/") ? pathname + "index.html" : pathname));
      // Seguridad: nunca se sirve nada fuera de la carpeta raíz (evita ../ y rutas absolutas).
      if (target !== base && !target.startsWith(base + sep)) return send(403, "text/plain; charset=utf-8", "Prohibido");
      if (!statSync(target).isFile()) return send(404, "text/plain; charset=utf-8", "No encontrado");
      res.writeHead(200, { ...headers, "Content-Type": TYPES[extname(target)] ?? "application/octet-stream" });
      createReadStream(target).pipe(res);
    } catch {
      send(404, "text/plain; charset=utf-8", "No encontrado");
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const port = Number(process.env.PORT || 3000);
  const server = createStaticServer({ root: resolve(root, "public"), headers: loadHeaders(resolve(root, "vercel.json")) });
  server.listen(port, () => console.log(`Sirviendo public/ con las cabeceras de producción en http://localhost:${port}`));
}
