// Utilidades de los tests canary (puras y sin red, para poder probarlas aparte).

/**
 * Extrae las rutas relativas que importa un módulo ES: `import x from "./a.js"`, `export * from "./b.js"`,
 * `import "./c.js"` e `import("./d.js")`. Ignora paquetes (`node:`, URLs, nombres sin ./).
 * @param {string} source Código del módulo.
 * @returns {string[]} Rutas relativas, sin duplicados, en orden de aparición.
 */
export function extractRelativeImports(rawSource) {
  // Se quitan los comentarios para no tratar como import real uno que solo aparece comentado (falsa alarma).
  // Los `//` de una URL dentro de una cadena van precedidos de ":" y no se tocan.
  const source = rawSource.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
  const found = new Set();
  const patterns = [/\b(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']/g, /\bimport\s*["']([^"']+)["']/g, /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      if (match[1].startsWith("./") || match[1].startsWith("../")) found.add(match[1]);
    }
  }
  return [...found];
}

/**
 * Extrae el valor de un atributo de la primera etiqueta que cumple un patrón.
 * @param {string} html
 * @param {RegExp} tagPattern Patrón de la etiqueta completa (con un grupo de captura para el atributo).
 * @returns {string | null}
 */
export function firstMatch(html, tagPattern) {
  return html.match(tagPattern)?.[1] ?? null;
}

/**
 * Descarga una URL con tiempo máximo y reintentos (los canary no deben fallar por un parpadeo de red).
 * @param {string} url
 * @param {{ retries?: number, timeoutMs?: number, fetchImpl?: typeof fetch }} [options]
 * @returns {Promise<{ status: number, headers: Headers, text: string, ms: number }>}
 */
export async function fetchWithRetry(url, { retries = 2, timeoutMs = 10000, fetchImpl = fetch } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const started = Date.now();
    try {
      const response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs), redirect: "follow" });
      const text = await response.text();
      // Un 5xx puede ser transitorio: se reintenta. Un 4xx es una respuesta real y se devuelve.
      if (response.status >= 500 && attempt < retries) {
        lastError = new Error(`HTTP ${response.status}`);
        continue;
      }
      return { status: response.status, headers: response.headers, text, ms: Date.now() - started };
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`No se pudo obtener ${url} tras ${retries + 1} intentos: ${lastError?.message ?? lastError}`);
}
