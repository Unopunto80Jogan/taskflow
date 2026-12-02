#!/usr/bin/env node
/**
 * Puntúa de forma objetiva a cada participante (asistentes de IA y la solución manual, sin IA):
 *   - Generación de funciones: ejecuta los tests de test/ai/specs contra el código entregado.
 *   - Detección de fallos: pre-puntúa con las regex de ground-truth.json (confirmar leyendo la respuesta).
 * Un participante es cualquier carpeta con respuestas en docs/ai/resultados/<nombre>/ o con código en
 * docs/ai/ejercicios/candidatos/<nombre>/ (las que empiezan por "_" son controles y no puntúan).
 * Escribe docs/ai/resultados/score.md.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const EX = resolve(ROOT, "docs/ai/ejercicios");
const RES = resolve(ROOT, "docs/ai/resultados");
const SPECS = ["parseQuickAdd", "sortTasks", "debounce", "history"];
const NAMES = { claude: "Claude", chatgpt: "ChatGPT", manual: "Manual (sin IA)" };
const label = (name) => NAMES[name] ?? name;

const subdirs = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith("_")).map((d) => d.name) : []);
const hasFiles = (dir, ext) => existsSync(dir) && readdirSync(dir).some((f) => f.endsWith(ext));

/** @returns {{ pass: number, total: number } | null} `null` si el participante no ha entregado ese módulo. */
function runSpec(participant, moduleName) {
  if (!existsSync(resolve(EX, `candidatos/${participant}/${moduleName}.js`))) return null;
  const r = spawnSync(process.execPath, ["--test", "--test-reporter=tap", resolve(ROOT, `test/ai/specs/${moduleName}.spec.mjs`)], {
    env: { ...process.env, CANDIDATES: resolve(EX, `candidatos/${participant}`), NODE_NO_WARNINGS: "1" },
    encoding: "utf8",
  });
  const out = `${r.stdout}\n${r.stderr}`;
  const num = (name) => Number(out.match(new RegExp(`# ${name} (\\d+)`))?.[1] ?? 0);
  return { pass: num("pass"), total: num("tests") };
}

/** @returns {Array<{ id: string, found: boolean | null }>} */
function scoreBugs(participant) {
  const truth = JSON.parse(readFileSync(resolve(EX, "bugs/ground-truth.json"), "utf8"));
  const rows = [];
  for (const [id, bugs] of Object.entries(truth)) {
    if (id.startsWith("_")) continue;
    const file = resolve(RES, participant, `${id}.md`);
    const text = existsSync(file) ? readFileSync(file, "utf8") : null;
    for (const bug of bugs) rows.push({ id: bug.id, found: text === null ? null : new RegExp(bug.detect, "i").test(text) });
  }
  return rows;
}

const participants = [...new Set([...subdirs(RES).filter((d) => hasFiles(resolve(RES, d), ".md")), ...subdirs(resolve(EX, "candidatos")).filter((d) => hasFiles(resolve(EX, "candidatos", d), ".js"))])];
if (participants.length === 0) {
  console.error("No hay resultados en docs/ai/resultados/<participante>/ ni código en docs/ai/ejercicios/candidatos/<participante>/");
  process.exit(1);
}

const header = (title) => [`| ${title} | ${participants.map(label).join(" | ")} |`, `|---|${participants.map(() => "---|").join("")}`];
const lines = ["# Puntuación objetiva", "", `> Generado por \`tools/ai-compare/score.mjs\` el ${new Date().toISOString().slice(0, 10)}. "sin entrega" significa que ese participante no ha aportado esa solución (no es lo mismo que 0 tests superados).`, ""];

// ---- Generación de funciones
lines.push("## Generación de funciones (tests automáticos)", "", ...header("Función"));
const totals = Object.fromEntries(participants.map((p) => [p, { pass: 0, total: 0, delivered: 0 }]));
for (const mod of SPECS) {
  const cells = participants.map((p) => {
    const result = runSpec(p, mod);
    if (!result) return "sin entrega";
    totals[p].pass += result.pass;
    totals[p].total += result.total;
    totals[p].delivered++;
    return `${result.pass}/${result.total}`;
  });
  lines.push(`| ${mod} | ${cells.join(" | ")} |`);
}
lines.push(`| **Total** | ${participants.map((p) => (totals[p].delivered === 0 ? "—" : `**${totals[p].pass}/${totals[p].total}** (${totals[p].delivered} de ${SPECS.length} funciones)`)).join(" | ")} |`, "");

// ---- Detección de fallos
const withAnswers = participants.filter((p) => hasFiles(resolve(RES, p), ".md"));
if (withAnswers.length > 0) {
  lines.push("## Detección de fallos (pre-puntuación automática, confirmar manualmente)", "", `| Fallo | ${withAnswers.map(label).join(" | ")} |`, `|---|${withAnswers.map(() => "---|").join("")}`);
  const rows = Object.fromEntries(withAnswers.map((p) => [p, scoreBugs(p)]));
  rows[withAnswers[0]].forEach((row, i) => {
    lines.push(`| ${row.id} | ${withAnswers.map((p) => { const f = rows[p][i].found; return f === null ? "sin respuesta" : f ? "detectado" : "no detectado"; }).join(" | ")} |`);
  });
  lines.push(`| **Total** | ${withAnswers.map((p) => `**${rows[p].filter((r) => r.found).length}/${rows[p].length}**`).join(" | ")} |`, "");
}

writeFileSync(resolve(RES, "score.md"), lines.join("\n"));
console.log(lines.join("\n"));
