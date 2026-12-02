#!/usr/bin/env node
/**
 * Puntúa de forma objetiva a cada asistente que tenga resultados en docs/ai/resultados/<asistente>/:
 *   - Generación de funciones: ejecuta los tests de docs/ai/ejercicios/specs contra el código generado.
 *   - Detección de fallos: pre-puntúa con las regex de ground-truth.json (confirmar leyendo la respuesta).
 * Escribe docs/ai/resultados/score.md.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const EX = resolve(ROOT, "docs/ai/ejercicios");
const RES = resolve(ROOT, "docs/ai/resultados");
const SPECS = ["parseQuickAdd", "sortTasks", "debounce"];
const NAMES = { claude: "Claude", chatgpt: "ChatGPT" };

/** Ejecuta un spec contra un asistente y devuelve {pass, total}. */
function runSpec(assistant, moduleName) {
  const spec = resolve(ROOT, `test/ai/specs/${moduleName}.spec.mjs`);
  const r = spawnSync(process.execPath, ["--test", "--test-reporter=tap", spec], {
    env: { ...process.env, CANDIDATES: resolve(EX, `candidatos/${assistant}`), NODE_NO_WARNINGS: "1" },
    encoding: "utf8",
  });
  const out = `${r.stdout}\n${r.stderr}`;
  const num = (label) => Number(out.match(new RegExp(`# ${label} (\\d+)`))?.[1] ?? 0);
  return { pass: num("pass"), total: num("tests") };
}

function scoreBugs(assistant) {
  const truth = JSON.parse(readFileSync(resolve(EX, "bugs/ground-truth.json"), "utf8"));
  const rows = [];
  for (const [id, bugs] of Object.entries(truth)) {
    if (id.startsWith("_")) continue;
    const file = resolve(RES, assistant, `${id}.md`);
    const text = existsSync(file) ? readFileSync(file, "utf8") : null;
    for (const bug of bugs) {
      rows.push({ id: bug.id, found: text === null ? null : new RegExp(bug.detect, "i").test(text) });
    }
  }
  return rows;
}

const assistants = existsSync(RES)
  ? readdirSync(RES, { withFileTypes: true }).filter((d) => d.isDirectory() && readdirSync(resolve(RES, d.name)).some((f) => f.endsWith(".md"))).map((d) => d.name)
  : [];

if (assistants.length === 0) {
  console.error("No hay resultados en docs/ai/resultados/<asistente>/");
  process.exit(1);
}

const lines = ["# Puntuación objetiva", "", `> Generado por \`tools/ai-compare/score.mjs\` el ${new Date().toISOString().slice(0, 10)}.`, ""];

lines.push("## Generación de funciones (tests automáticos)", "", "| Función | " + assistants.map((a) => NAMES[a] ?? a).join(" | ") + " |", "|---|" + assistants.map(() => "---|").join(""));
const genTotals = Object.fromEntries(assistants.map((a) => [a, { pass: 0, total: 0 }]));
for (const mod of SPECS) {
  const cells = assistants.map((a) => {
    const r = runSpec(a, mod);
    genTotals[a].pass += r.pass;
    genTotals[a].total += r.total;
    return `${r.pass}/${r.total}`;
  });
  lines.push(`| ${mod} | ${cells.join(" | ")} |`);
}
lines.push(`| **Total** | ${assistants.map((a) => `**${genTotals[a].pass}/${genTotals[a].total}**`).join(" | ")} |`, "");

lines.push("## Detección de fallos (pre-puntuación automática, confirmar manualmente)", "", "| Fallo | " + assistants.map((a) => NAMES[a] ?? a).join(" | ") + " |", "|---|" + assistants.map(() => "---|").join(""));
const bugRows = Object.fromEntries(assistants.map((a) => [a, scoreBugs(a)]));
const ids = bugRows[assistants[0]].map((r) => r.id);
ids.forEach((id, i) => {
  lines.push(`| ${id} | ${assistants.map((a) => { const f = bugRows[a][i].found; return f === null ? "sin respuesta" : f ? "detectado" : "no detectado"; }).join(" | ")} |`);
});
lines.push(`| **Total** | ${assistants.map((a) => `**${bugRows[a].filter((r) => r.found).length}/${ids.length}**`).join(" | ")} |`, "");

writeFileSync(resolve(RES, "score.md"), lines.join("\n"));
console.log(lines.join("\n"));
