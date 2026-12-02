import { test } from "node:test";
import assert from "node:assert/strict";
import { createOpenAIClient, extractJsBlock } from "../../tools/ai-compare/openai-client.mjs";

const ok = (text) => ({
  ok: true,
  status: 200,
  headers: new Headers(),
  json: async () => ({ choices: [{ message: { content: text } }], usage: { total_tokens: 42 }, model: "m-test" }),
});
const fail = (status, message, headers = {}) => ({
  ok: false,
  status,
  headers: new Headers(headers),
  json: async () => ({ error: { message } }),
});

test("devuelve texto, uso y modelo en el caso feliz", async () => {
  const client = createOpenAIClient({ apiKey: "k", model: "m", fetchImpl: async () => ok("hola") });
  const r = await client.chat("x");
  assert.equal(r.text, "hola");
  assert.equal(r.usage.total_tokens, 42);
  assert.equal(r.model, "m-test");
});

test("envía la clave por cabecera, el modelo y la temperatura 0", async () => {
  let seen;
  const client = createOpenAIClient({
    apiKey: "secreta",
    model: "m",
    fetchImpl: async (url, init) => ((seen = { url, init }), ok("ok")),
  });
  await client.chat("pregunta");
  assert.equal(seen.url, "https://api.openai.com/v1/chat/completions");
  assert.equal(seen.init.headers.Authorization, "Bearer secreta");
  const body = JSON.parse(seen.init.body);
  assert.equal(body.model, "m");
  assert.equal(body.temperature, 0);
  assert.deepEqual(body.messages, [{ role: "user", content: "pregunta" }]);
});

test("reintenta tras un 429 respetando retry-after", async () => {
  const waits = [];
  let calls = 0;
  const client = createOpenAIClient({
    apiKey: "k",
    model: "m",
    sleep: async (ms) => void waits.push(ms),
    fetchImpl: async () => (++calls === 1 ? fail(429, "rate limit", { "retry-after": "7" }) : ok("ya")),
  });
  assert.equal((await client.chat("x")).text, "ya");
  assert.equal(calls, 2);
  assert.deepEqual(waits, [7000]);
});

test("se rinde tras agotar los reintentos del 429", async () => {
  const client = createOpenAIClient({ apiKey: "k", model: "m", maxRetries: 2, sleep: async () => {}, fetchImpl: async () => fail(429, "rate limit") });
  await assert.rejects(client.chat("x"), /429/);
});

test("reintenta sin temperature si el modelo no la admite", async () => {
  const bodies = [];
  const client = createOpenAIClient({
    apiKey: "k",
    model: "m",
    fetchImpl: async (_url, init) => {
      bodies.push(JSON.parse(init.body));
      return bodies.length === 1 ? fail(400, "Unsupported value: 'temperature' does not support 0") : ok("bien");
    },
  });
  assert.equal((await client.chat("x")).text, "bien");
  assert.equal("temperature" in bodies[0], true);
  assert.equal("temperature" in bodies[1], false);
});

test("un error 401 se propaga sin reintentar y sin filtrar la clave", async () => {
  let calls = 0;
  const client = createOpenAIClient({
    apiKey: "sk-supersecreta",
    model: "m",
    fetchImpl: async () => (calls++, fail(401, "Incorrect API key provided: sk-supersecreta")),
  });
  await assert.rejects(client.chat("x"), (error) => {
    assert.match(error.message, /401/);
    assert.doesNotMatch(error.message, /supersecreta/);
    return true;
  });
  assert.equal(calls, 1);
});

test("exige clave de API", () => {
  assert.throws(() => createOpenAIClient({ apiKey: "", model: "m" }), /clave/i);
});

test("extractJsBlock extrae el primer bloque js", () => {
  assert.equal(extractJsBlock("antes\n```js\nconst a = 1;\n```\ndespués"), "const a = 1;\n");
  assert.equal(extractJsBlock("```javascript\nx()\n```"), "x()\n");
  assert.equal(extractJsBlock("sin código"), null);
});
