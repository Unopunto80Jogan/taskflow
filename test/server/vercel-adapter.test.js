// Adaptador para las funciones de Vercel (api/index.js): la MISMA aplicación, empaquetada como función.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

/** Importa el adaptador con un entorno controlado (el módulo lee process.env al cargarse). */
async function loadAdapter(env = {}) {
  const saved = { ...process.env };
  for (const key of ["PORT", "SERVE_FRONTEND", "TRUST_PROXY", "CORS_ORIGIN", "LOG_LEVEL", "NODE_ENV", "DATABASE_URL", "TASKFLOW_DATABASE_URL", "TASKFLOW_POSTGRES_URL", "POSTGRES_URL"]) delete process.env[key];
  Object.assign(process.env, { LOG_LEVEL: "silent", ...env });
  try {
    // El parámetro de la URL evita que Node reutilice el módulo ya cargado con otro entorno
    return (await import(`../../api/index.js?${Math.random()}`)).default;
  } finally {
    process.env = saved;
  }
}

/** Levanta la función de Vercel (que es una función (req, res)) en un servidor HTTP de pruebas. */
async function serve(handler) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, close: () => new Promise((resolve) => (server.closeAllConnections(), server.close(resolve))) };
}

test("el adaptador exporta la aplicación Express como función (req, res), que es lo que Vercel invoca", async () => {
  const handler = await loadAdapter();
  assert.equal(typeof handler, "function");
});

test("sin PORT ni .env funciona: en una función serverless no hay puerto ni archivo de configuración", async () => {
  const handler = await loadAdapter();
  const { base, close } = await serve(handler);
  try {
    const res = await fetch(`${base}/api/v1/health`);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).status, "ok");
  } finally {
    await close();
  }
});

test("la API completa responde igual que en el contenedor (crear, listar, error 400, 404)", async () => {
  const { base, close } = await serve(await loadAdapter());
  try {
    const created = await fetch(`${base}/api/v1/tasks`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "En Vercel" }) });
    assert.equal(created.status, 201);
    const list = await (await fetch(`${base}/api/v1/tasks`)).json();
    assert.equal(list.length, 1);
    assert.equal((await fetch(`${base}/api/v1/tasks`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status, 400);
    assert.equal((await fetch(`${base}/api/v1/tasks/999`, { method: "DELETE" })).status, 404);
  } finally {
    await close();
  }
});

test("el adaptador NO sirve el frontend (lo hace Vercel como archivos estáticos)", async () => {
  const { base, close } = await serve(await loadAdapter());
  try {
    assert.equal((await fetch(`${base}/`)).status, 404);
  } finally {
    await close();
  }
});

test("detrás del proxy de Vercel el límite de peticiones usa la IP real (TRUST_PROXY=true por defecto)", async () => {
  const { base, close } = await serve(await loadAdapter({ RATE_LIMIT_MAX: "2" }));
  try {
    const ask = (ip) => fetch(`${base}/api/v1/tasks`, { headers: { "X-Forwarded-For": ip } });
    assert.equal((await ask("203.0.113.1")).status, 200);
    assert.equal((await ask("203.0.113.1")).status, 200);
    assert.equal((await ask("203.0.113.1")).status, 429);
    assert.equal((await ask("203.0.113.2")).status, 200, "otro cliente tiene su propio contador");
  } finally {
    await close();
  }
});

test("vercel.json redirige /api/* a la función y conserva las cabeceras de seguridad", () => {
  const config = JSON.parse(readFileSync("vercel.json", "utf8"));
  assert.deepEqual(config.rewrites, [{ source: "/api/(.*)", destination: "/api" }]);
  const rule = config.headers.find((h) => h.source === "/(.*)");
  assert.ok(rule.headers.some((h) => h.key === "Content-Security-Policy" && h.value.includes("default-src 'self'")));
  assert.equal(config.outputDirectory, "public");
});

test("/health declara el almacenamiento: memoria sin base de datos y postgres con TASKFLOW_DATABASE_URL (sin conectar todavía)", async () => {
  for (const [env, expected] of [
    [{}, "memory"],
    [{ TASKFLOW_DATABASE_URL: "postgresql://u:p@ep-ejemplo.neon.tech/neondb" }, "postgres"],
  ]) {
    const { base, close } = await serve(await loadAdapter(env));
    try {
      const res = await fetch(`${base}/api/v1/health`);
      assert.equal((await res.json()).storage, expected);
    } finally {
      await close();
    }
  }
});
