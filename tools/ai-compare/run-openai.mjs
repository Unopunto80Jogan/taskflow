#!/usr/bin/env node
/**
 * Lanza los prompts de docs/ai/ejercicios/prompts.json contra la API de OpenAI (ChatGPT)
 * y guarda las respuestas en docs/ai/resultados/chatgpt/.
 *
 * Uso (PowerShell):
 *   $env:OPENAI_API_KEY = "sk-..."          # la clave NUNCA se escribe en archivos ni se sube a Git
 *   $env:OPENAI_MODEL = "gpt-4o-mini"       # opcional
 *   node tools/ai-compare/run-openai.mjs                # todos los prompts
 *   node tools/ai-compare/run-openai.mjs --only=C1,G2   # solo algunos
 *   node tools/ai-compare/run-openai.mjs --dry-run      # muestra los prompts sin llamar a la API
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createOpenAIClient, extractJsBlock } from "./openai-client.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const EX = resolve(ROOT, "docs/ai/ejercicios");
const OUT = resolve(ROOT, "docs/ai/resultados/chatgpt");
const CAND = resolve(EX, "candidatos/chatgpt");

const args = process.argv.slice(2);
const flag = (name) => args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
const dryRun = Boolean(flag("dry-run"));
const only = flag("only")?.split("=")[1]?.split(",").filter(Boolean) ?? null;
const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
const apiKey = process.env.OPENAI_API_KEY;

/** Construye el mensaje de usuario: el prompt y, si procede, el código a revisar. */
function buildUserMessage(item) {
  if (!item.codeFile) return item.prompt;
  const code = readFileSync(resolve(EX, item.codeFile), "utf8").trimEnd();
  return `${item.prompt}\n\n\`\`\`js\n${code}\n\`\`\``;
}

const items = JSON.parse(readFileSync(resolve(EX, "prompts.json"), "utf8")).filter((i) => !only || only.includes(i.id));
if (items.length === 0) {
  console.error("Ningún prompt coincide con --only.");
  process.exit(1);
}

if (dryRun) {
  for (const item of items) console.log(`\n=== ${item.id} (${item.tipo}) ===\n${buildUserMessage(item)}`);
  process.exit(0);
}
if (!apiKey) {
  console.error('Falta OPENAI_API_KEY. En PowerShell:  $env:OPENAI_API_KEY = "sk-..."');
  process.exit(1);
}

const client = createOpenAIClient({ apiKey, model });
mkdirSync(OUT, { recursive: true });
mkdirSync(CAND, { recursive: true });
console.log(`Modelo: ${model} · ${items.length} prompts`);

let failures = 0;
for (const item of items) {
  process.stdout.write(`${item.id} ${item.titulo}... `);
  try {
    const r = await client.chat(buildUserMessage(item));
    const header = `<!-- asistente: ChatGPT (API) | modelo: ${r.model} | fecha: ${new Date().toISOString()} | tokens: ${r.usage.total_tokens ?? "?"} | ms: ${r.ms} -->`;
    writeFileSync(resolve(OUT, `${item.id}.md`), `${header}\n\n${r.text}\n`);
    if (item.modulo) {
      const code = extractJsBlock(r.text);
      if (code) writeFileSync(resolve(CAND, `${item.modulo}.js`), code);
      else console.warn("(sin bloque ```js) ");
    }
    console.log(`ok (${r.usage.total_tokens ?? "?"} tokens, ${r.ms} ms)`);
  } catch (error) {
    failures++;
    console.log("ERROR");
    console.error("  " + error.message);
  }
}
console.log("\nSiguiente paso:  node tools/ai-compare/score.mjs");
process.exit(failures > 0 ? 2 : 0);
