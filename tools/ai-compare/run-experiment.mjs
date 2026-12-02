#!/usr/bin/env node
/**
 * Experimento de ingeniería de prompts: lanza las tareas de generación de código (G1 a G4) contra la API de
 * OpenAI con distintas variantes de prompt (sin rol, con rol, con rol y ejemplos) y guarda el código de cada
 * variante como un participante distinto: `chatgpt-zero-shot`, `chatgpt-rol`, `chatgpt-few-shot`.
 * Después, `npm run ai:score` los puntúa con los mismos tests.
 *
 * Uso (PowerShell):
 *   $env:OPENAI_API_KEY = "sk-..."
 *   node tools/ai-compare/run-experiment.mjs --dry-run                       # muestra los prompts, sin llamar a la API
 *   node tools/ai-compare/run-experiment.mjs --only=G1,G4 --variants=zero-shot,few-shot
 *   node tools/ai-compare/run-experiment.mjs                                 # todo (3 variantes x 4 tareas = 12 llamadas)
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createOpenAIClient, extractJsBlock } from "./openai-client.mjs";
import { buildVariantMessages, participantName } from "./variants.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const EX = resolve(ROOT, "docs/ai/ejercicios");
const RES = resolve(ROOT, "docs/ai/resultados");

const args = process.argv.slice(2);
const flag = (name) => args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
const list = (name) => flag(name)?.split("=")[1]?.split(",").filter(Boolean) ?? null;
const dryRun = Boolean(flag("dry-run"));
const onlyTasks = list("only");
const onlyVariants = list("variants");
const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
const apiKey = process.env.OPENAI_API_KEY;

const config = JSON.parse(readFileSync(resolve(EX, "variants.json"), "utf8"));
const tasks = JSON.parse(readFileSync(resolve(EX, "prompts.json"), "utf8")).filter((i) => i.tipo === "generacion" && (!onlyTasks || onlyTasks.includes(i.id)));
const variants = config.variants.filter((v) => !onlyVariants || onlyVariants.includes(v.id));

if (tasks.length === 0 || variants.length === 0) {
  console.error("Ninguna tarea o variante coincide con --only / --variants.");
  process.exit(1);
}

if (dryRun) {
  for (const variant of variants) {
    for (const task of tasks) {
      const { system, user } = buildVariantMessages(task, variant, config);
      console.log(`\n=== ${task.id} · variante ${variant.id} ===\n${system ? `[sistema] ${system}\n\n` : ""}[usuario] ${user}`);
    }
  }
  process.exit(0);
}
if (!apiKey) {
  console.error('Falta OPENAI_API_KEY. En PowerShell:  $env:OPENAI_API_KEY = "sk-..."');
  process.exit(1);
}

const client = createOpenAIClient({ apiKey, model });
console.log(`Modelo: ${model} · ${variants.length} variantes x ${tasks.length} tareas = ${variants.length * tasks.length} llamadas`);

let failures = 0;
for (const variant of variants) {
  const participant = participantName("chatgpt", variant.id);
  mkdirSync(resolve(RES, participant), { recursive: true });
  mkdirSync(resolve(EX, "candidatos", participant), { recursive: true });
  for (const task of tasks) {
    process.stdout.write(`${participant} ${task.id}... `);
    try {
      const { system, user } = buildVariantMessages(task, variant, config);
      const r = await client.chat(user, { system });
      writeFileSync(resolve(RES, participant, `${task.id}.md`), `<!-- asistente: ChatGPT (API) | modelo: ${r.model} | variante: ${variant.id} | fecha: ${new Date().toISOString()} | tokens: ${r.usage.total_tokens ?? "?"} -->\n\n${r.text}\n`);
      const code = extractJsBlock(r.text);
      if (code) writeFileSync(resolve(EX, "candidatos", participant, `${task.modulo}.js`), code);
      console.log(code ? `ok (${r.usage.total_tokens ?? "?"} tokens)` : "ok (sin bloque js)");
    } catch (error) {
      failures++;
      console.log("ERROR");
      console.error("  " + error.message);
    }
  }
}
console.log("\nSiguiente paso:  npm run ai:score");
process.exit(failures > 0 ? 2 : 0);
