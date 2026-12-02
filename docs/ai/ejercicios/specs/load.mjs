// Carga un candidato (código generado por un asistente) según la variable CANDIDATES.
// Uso: CANDIDATES=docs/ai/ejercicios/candidatos/claude node --test docs/ai/ejercicios/specs/
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * @param {string} moduleName nombre del módulo, p. ej. "debounce"
 * @returns {Promise<Record<string, any> | null>} el módulo, o null si no existe o no compila
 */
export async function loadCandidate(moduleName) {
  const dir = process.env.CANDIDATES;
  if (!dir) throw new Error("Falta la variable CANDIDATES (carpeta con los candidatos).");
  const file = resolve(dir, `${moduleName}.js`);
  if (!existsSync(file)) return null;
  try {
    return await import(pathToFileURL(file).href);
  } catch {
    return null;
  }
}
