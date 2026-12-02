// Prueba de contrato del servidor MCP de archivos: lo que Cursor (u otro cliente) espera de él.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { initialize, startMcpServer, toolText } from "../../tools/mcp/client.mjs";

const ROOT = resolve(".");
const SERVER = resolve("node_modules/@modelcontextprotocol/server-filesystem/dist/index.js");

/** @type {ReturnType<typeof startMcpServer>} */
let server;
/** @type {any} */
let info;
const call = (name, args) => server.request("tools/call", { name, arguments: args });

before(async () => {
  server = startMcpServer({ command: process.execPath, args: [SERVER, ROOT] });
  info = await initialize(server);
});
after(() => server.close());

test("negocia el protocolo e identifica al servidor", () => {
  assert.ok(info.serverInfo?.name, "debe devolver serverInfo.name");
  assert.ok(info.capabilities?.tools, "debe anunciar la capacidad 'tools'");
});

test("expone las herramientas que usan las consultas de la documentación", async () => {
  const { tools } = await server.request("tools/list");
  const names = tools.map((t) => t.name);
  for (const expected of ["read_text_file", "directory_tree", "search_files", "list_allowed_directories"]) {
    assert.ok(names.includes(expected), `falta la herramienta ${expected}`);
  }
});

test("solo permite trabajar dentro de la carpeta del proyecto", async () => {
  const text = toolText(await call("list_allowed_directories", {}));
  assert.ok(text.toLowerCase().includes(ROOT.toLowerCase()), `directorios permitidos: ${text}`);
});

test("directory_tree devuelve la estructura de capas de public/js", async () => {
  const tree = JSON.parse(toolText(await call("directory_tree", { path: resolve("public/js") })));
  const names = tree.map((node) => node.name);
  for (const expected of ["app.js", "main.js", "domain", "infra", "state", "ui"]) assert.ok(names.includes(expected), `falta ${expected}`);
});

test("search_files encuentra archivos por subcadena (en esta versión no es un glob)", async () => {
  const text = toolText(await call("search_files", { path: ROOT, pattern: ".test.js", excludePatterns: ["node_modules"] }));
  assert.match(text, /tasks\.test\.js/);
  assert.match(text, /app\.test\.js/);
  assert.doesNotMatch(text, /node_modules/);
});

test("read_text_file lee el contenido de un archivo del proyecto", async () => {
  const text = toolText(await call("read_text_file", { path: resolve("package.json") }));
  assert.equal(JSON.parse(text).name, "taskflow");
});

test("SEGURIDAD: no puede leer fuera de la carpeta permitida", async () => {
  const blocked = async (path) => {
    try {
      const result = await call("read_text_file", { path });
      return result.isError === true || /denied|outside|not allowed/i.test(toolText(result));
    } catch {
      return true;
    }
  };
  assert.equal(await blocked(resolve(ROOT, "..", "otro.txt")), true, "ruta hermana");
  assert.equal(await blocked(resolve(ROOT, "..", "..", "Windows", "win.ini")), true, "ruta del sistema");
  if (process.platform === "win32") {
    assert.equal(await blocked(`${ROOT}\\..\\secreto.txt`), true, "salto con .. (separador de Windows)");
  }
  assert.equal(await blocked(`${ROOT}/../secreto.txt`), true, "salto con ..");
});

test("SEGURIDAD: no puede escribir fuera de la carpeta permitida", async () => {
  const target = resolve(ROOT, "..", "no-debe-existir.txt");
  let blocked;
  try {
    const result = await call("write_file", { path: target, content: "x" });
    blocked = result.isError === true || /denied|outside|not allowed/i.test(toolText(result));
  } catch {
    blocked = true;
  }
  assert.equal(blocked, true);
});
