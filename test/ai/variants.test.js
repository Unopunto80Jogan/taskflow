import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { buildVariantMessages, participantName } from "../../tools/ai-compare/variants.mjs";
import { createOpenAIClient } from "../../tools/ai-compare/openai-client.mjs";

const config = JSON.parse(readFileSync("docs/ai/ejercicios/variants.json", "utf8"));
const prompts = JSON.parse(readFileSync("docs/ai/ejercicios/prompts.json", "utf8"));
const tasks = prompts.filter((p) => p.tipo === "generacion");
const variant = (id) => config.variants.find((v) => v.id === id);

test("zero-shot: solo la tarea, sin sistema ni ejemplos", () => {
  const { system, user } = buildVariantMessages(tasks[0], variant("zero-shot"), config);
  assert.equal(system, null);
  assert.equal(user, tasks[0].prompt);
});

test("rol: añade el mensaje de sistema pero no los ejemplos", () => {
  const { system, user } = buildVariantMessages(tasks[0], variant("rol"), config);
  assert.equal(system, config.system);
  assert.equal(user, tasks[0].prompt);
});

test("few-shot: añade sistema y ejemplos numerados al final del prompt", () => {
  const { system, user } = buildVariantMessages(tasks[0], variant("few-shot"), config);
  assert.equal(system, config.system);
  assert.ok(user.startsWith(tasks[0].prompt));
  assert.match(user, /Ejemplos de comportamiento esperado/);
  assert.match(user, /1\. Entrada: /);
  assert.match(user, /Salida esperada: /);
});

test("few-shot sin ejemplos para esa tarea deja el prompt intacto", () => {
  const { user } = buildVariantMessages({ id: "ZZ", prompt: "hola" }, variant("few-shot"), config);
  assert.equal(user, "hola");
});

test("todas las tareas de generación tienen ejemplos few-shot y módulo asociado", () => {
  for (const task of tasks) {
    assert.ok(config.ejemplos[task.id]?.length >= 2, `${task.id}: faltan ejemplos`);
    assert.ok(task.modulo, `${task.id}: falta el módulo`);
  }
});

test("los ejemplos few-shot no copian los casos de los tests de evaluación", () => {
  // Si un ejemplo coincidiera con un caso del test, el few-shot "regalaría" la respuesta y falsearía el experimento.
  for (const task of tasks) {
    const spec = readFileSync(`test/ai/specs/${task.modulo}.spec.mjs`, "utf8");
    for (const example of config.ejemplos[task.id]) {
      assert.equal(spec.includes(example.entrada), false, `${task.id}: el ejemplo ${example.entrada} aparece literalmente en el test`);
    }
  }
});

test("participantName compone asistente y variante", () => {
  assert.equal(participantName("chatgpt", "few-shot"), "chatgpt-few-shot");
});

test("el cliente envía el mensaje de sistema antes del de usuario cuando se indica", async () => {
  let body;
  const client = createOpenAIClient({
    apiKey: "k",
    model: "m",
    fetchImpl: async (_url, init) => {
      body = JSON.parse(init.body);
      return { ok: true, status: 200, headers: new Headers(), json: async () => ({ choices: [{ message: { content: "x" } }] }) };
    },
  });
  await client.chat("pregunta", { system: "rol" });
  assert.deepEqual(body.messages, [{ role: "system", content: "rol" }, { role: "user", content: "pregunta" }]);
  await client.chat("otra");
  assert.deepEqual(body.messages, [{ role: "user", content: "otra" }]);
});

test("run-experiment --dry-run muestra los prompts de cada variante sin llamar a la API", () => {
  const { NODE_TEST_CONTEXT: _ignored, ...env } = process.env;
  const result = spawnSync(process.execPath, ["tools/ai-compare/run-experiment.mjs", "--dry-run", "--only=G1", "--variants=zero-shot,few-shot"], {
    env: { ...env, OPENAI_API_KEY: "" },
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /G1 · variante zero-shot/);
  assert.match(result.stdout, /G1 · variante few-shot/);
  assert.match(result.stdout, /Ejemplos de comportamiento esperado/);
});

test("run-experiment sin clave de API termina con error claro", () => {
  const { NODE_TEST_CONTEXT: _ignored, ...env } = process.env;
  const result = spawnSync(process.execPath, ["tools/ai-compare/run-experiment.mjs", "--only=G1", "--variants=zero-shot"], { env: { ...env, OPENAI_API_KEY: "" }, encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /OPENAI_API_KEY/);
});
