// El mapa del repositorio de cada README tiene que explicar TODOS los archivos que Git rastrea. Si alguien añade un
// archivo y no lo documenta, este test falla: así el mapa no puede quedarse anticuado sin que nadie lo note.
//
// Convención del mapa: la PRIMERA columna de cada fila lista las rutas. Un archivo se cita con su ruta completa entre
// comillas invertidas; dentro de la misma celda, los siguientes pueden citarse solo por su nombre (se resuelven respecto
// a la carpeta del anterior). Una ruta que termina en «/» cubre toda la carpeta. La segunda columna es texto libre.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { posix } from "node:path";

const tracked = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n").filter(Boolean);

/** @param {string} readme @param {RegExp} heading */
function mapSection(readme, heading) {
  const start = readme.search(heading);
  assert.ok(start >= 0, `no se encuentra el apartado del mapa (${heading})`);
  const rest = readme.slice(start + 1);
  const next = rest.search(/\n## /);
  return readme.slice(start, next < 0 ? undefined : start + 1 + next);
}

/** Rutas y carpetas citadas en el mapa. @param {string} section @returns {{ files: Set<string>, dirs: string[] }} */
function citedPaths(section) {
  const files = new Set();
  const dirs = [];
  for (const line of section.split("\n")) {
    if (!line.startsWith("|")) continue;
    let current = "";
    const firstCell = line.split("|")[1] ?? "";
    for (const [, token] of firstCell.matchAll(/`([^`\n]+)`/g)) {
      if (token.endsWith("/")) {
        if (token.includes("/") && token.indexOf("/") < token.length - 1) {
          dirs.push(token);
          current = token.replace(/\/$/, "");
        }
        continue; // una carpeta relativa suelta («claude/») no cubre nada por sí sola
      }
      if (token.includes("/")) {
        files.add(token);
        current = posix.dirname(token);
      } else {
        // Sin carpeta: se resuelve junto al archivo anterior de la celda; si no existe ahí, es un archivo de la raíz (Dockerfile, LICENSE…)
        const beside = current ? posix.join(current, token) : token;
        files.add(tracked.includes(beside) || !tracked.includes(token) ? beside : token);
      }
    }
  }
  return { files, dirs };
}

for (const [language, readmePath, heading] of [
  ["inglés", "README.md", /^## \d+\. Repository map$/m],
  ["español", "README.es.md", /^## \d+\. Mapa del repositorio$/m],
]) {
  test(`README (${language}): el mapa del repositorio explica todos los archivos rastreados`, () => {
    const { files, dirs } = citedPaths(mapSection(readFileSync(readmePath, "utf8"), heading));
    const missing = tracked.filter((file) => !files.has(file) && !dirs.some((dir) => file.startsWith(dir)));
    assert.deepEqual(missing, [], `archivos sin explicar en ${readmePath} (apartado «${heading.source}»):\n${missing.join("\n")}`);
  });

  test(`README (${language}): el mapa no cita archivos que ya no existen`, () => {
    const { files, dirs } = citedPaths(mapSection(readFileSync(readmePath, "utf8"), heading));
    const stale = [...files].filter((file) => !tracked.includes(file));
    const staleDirs = dirs.filter((dir) => !tracked.some((file) => file.startsWith(dir)));
    assert.deepEqual([...stale, ...staleDirs], [], `rutas citadas en ${readmePath} que no existen`);
  });
}
