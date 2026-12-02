/**
 * Cliente mínimo de la API de OpenAI (Chat Completions), sin dependencias.
 * Se inyectan `fetchImpl` y `sleep` para poder probarlo sin red.
 */

/**
 * @param {{ apiKey: string, model: string, fetchImpl?: typeof fetch, sleep?: (ms: number) => Promise<void>, maxRetries?: number }} options
 */
export function createOpenAIClient({
  apiKey,
  model,
  fetchImpl = globalThis.fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  maxRetries = 3,
}) {
  if (!apiKey) throw new Error("Falta la clave de API (OPENAI_API_KEY).");
  const mask = (text) => String(text).split(apiKey).join("***");

  /**
   * @param {string} userMessage
   * @param {{ system?: string | null }} [options] Mensaje de sistema opcional (rol).
   * @returns {Promise<{ text: string, usage: Record<string, number>, ms: number, model: string }>}
   */
  async function chat(userMessage, { system = null } = {}) {
    let withTemperature = true;
    for (let attempt = 1; ; attempt++) {
      const messages = [...(system ? [{ role: "system", content: system }] : []), { role: "user", content: userMessage }];
      const body = { model, messages, max_completion_tokens: 1800 };
      if (withTemperature) body.temperature = 0;

      const started = Date.now();
      const res = await fetchImpl("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
      });
      const ms = Date.now() - started;
      const json = await res.json().catch(() => ({}));

      if (res.ok) {
        return { text: json.choices?.[0]?.message?.content ?? "", usage: json.usage ?? {}, ms, model: json.model ?? model };
      }

      const message = json?.error?.message ?? `HTTP ${res.status}`;
      // Algunos modelos solo admiten la temperatura por defecto: reintentar sin ella.
      if (res.status === 400 && withTemperature && /temperature/i.test(message)) {
        withTemperature = false;
        continue;
      }
      // Límite de uso: esperar y reintentar.
      if (res.status === 429 && attempt <= maxRetries) {
        const seconds = Number(res.headers?.get?.("retry-after")) || 5 * attempt;
        await sleep(seconds * 1000);
        continue;
      }
      throw new Error(mask(`OpenAI respondió ${res.status}: ${message}`));
    }
  }

  return { chat };
}

/** Extrae el primer bloque de código JavaScript de un texto Markdown. */
export function extractJsBlock(text) {
  const match = String(text).match(/```(?:js|javascript|mjs)\s*\n([\s\S]*?)```/i);
  return match ? match[1].trimEnd() + "\n" : null;
}
