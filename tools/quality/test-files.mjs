// Enumera archivos de test de forma explícita. `node --test <carpeta>` se comporta distinto según la versión
// de Node (en 21+ la carpeta se interpreta como un glob y no se recorre), así que pasamos archivos concretos.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * @param {string[]} dirs Carpetas a recorrer (recursivo).
 * @returns {string[]} Rutas de los archivos *.test.js / *.test.mjs, ordenadas.
 */
export function listTestFiles(dirs) {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.test\.m?js$/.test(name)) files.push(full.split("\\").join("/"));
    }
  };
  for (const dir of dirs) walk(dir);
  return files;
}
