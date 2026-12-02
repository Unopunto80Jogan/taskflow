/**
 * Cliente MCP mínimo por stdio (JSON-RPC 2.0, un mensaje JSON por línea), sin dependencias.
 * Sirve para verificar servidores MCP desde terminal y desde los tests.
 */
import { spawn } from "node:child_process";

/**
 * @param {object} options
 * @param {string} options.command Ejecutable (p. ej. process.execPath).
 * @param {string[]} options.args
 * @param {number} [options.timeoutMs] Tiempo máximo por petición.
 */
export function startMcpServer({ command, args, timeoutMs = 15000 }) {
  const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
  let nextId = 1;
  let buffer = "";
  let stderr = "";
  /** @type {Map<number, { resolve: (v: any) => void, reject: (e: Error) => void, timer: NodeJS.Timeout }>} */
  const pending = new Map();

  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    buffer += chunk;
    let newline;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        continue; // línea que no es JSON: se ignora
      }
      const waiter = pending.get(message.id);
      if (!waiter) continue;
      pending.delete(message.id);
      clearTimeout(waiter.timer);
      if (message.error) waiter.reject(new Error(`${message.error.code}: ${message.error.message}`));
      else waiter.resolve(message.result);
    }
  });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => (stderr += chunk));
  child.on("exit", (code) => {
    for (const [id, waiter] of pending) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error(`El servidor MCP terminó (código ${code}). stderr: ${stderr.slice(-400)}`));
      pending.delete(id);
    }
  });

  const send = (message) => child.stdin.write(JSON.stringify(message) + "\n");

  return {
    /** @param {string} method @param {object} [params] */
    request(method, params = {}) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`Tiempo agotado esperando "${method}". stderr: ${stderr.slice(-400)}`));
        }, timeoutMs);
        pending.set(id, { resolve, reject, timer });
        send({ jsonrpc: "2.0", id, method, params });
      });
    },
    /** @param {string} method @param {object} [params] */
    notify: (method, params = {}) => send({ jsonrpc: "2.0", method, params }),
    stderr: () => stderr,
    close() {
      child.stdin.end();
      child.kill();
    },
  };
}

/** Handshake estándar de MCP: initialize + notifications/initialized. */
export async function initialize(server) {
  const result = await server.request("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "taskflow-verify", version: "1.0.0" },
  });
  server.notify("notifications/initialized");
  return result;
}

/** Texto de una respuesta de herramienta (concatena los bloques de texto). */
export const toolText = (result) => (result?.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
