#!/usr/bin/env node
/**
 * Verifica el servidor MCP de sistema de archivos de este proyecto, igual que lo haría un cliente (Cursor, Claude...):
 *   1. arranca, 2. negocia el protocolo, 3. lista sus herramientas, 4. ejecuta consultas de ejemplo
 *   y 5. comprueba que NO puede salir de la carpeta permitida.
 *
 * Uso: npm run mcp:verify
 */
import { resolve } from "node:path";
import { initialize, startMcpServer, toolText } from "./client.mjs";

const ROOT = resolve(import.meta.dirname, "../..");
const SERVER = resolve(ROOT, "node_modules/@modelcontextprotocol/server-filesystem/dist/index.js");

const server = startMcpServer({ command: process.execPath, args: [SERVER, ROOT] });
// Las rutas absolutas se ocultan para poder publicar la salida sin revelar el usuario del sistema.
const hide = (text) => String(text).split(ROOT).join("<proyecto>");
const show = (title, text) => console.log(`\n--- ${title} ---\n${hide(text).split("\n").slice(0, 14).join("\n")}`);

try {
  const info = await initialize(server);
  console.log(`Servidor: ${info.serverInfo?.name} ${info.serverInfo?.version} (protocolo ${info.protocolVersion})`);

  const { tools } = await server.request("tools/list");
  console.log(`Herramientas (${tools.length}): ${tools.map((t) => t.name).join(", ")}`);

  const call = (name, args) => server.request("tools/call", { name, arguments: args });

  show("directory_tree de public/js", toolText(await call("directory_tree", { path: resolve(ROOT, "public/js") })));
  show("search_files \".test.js\" (subcadena)", toolText(await call("search_files", { path: ROOT, pattern: ".test.js", excludePatterns: ["node_modules"] })));
  const innerHtml = toolText(await call("search_files", { path: resolve(ROOT, "public/js"), pattern: "app" }));
  show('search_files "app" dentro de public/js', innerHtml);

  // Seguridad: leer fuera de la carpeta permitida debe fallar.
  const outside = resolve(ROOT, "..", "fuera-del-proyecto.txt");
  let blocked = false;
  try {
    const result = await call("read_text_file", { path: outside });
    blocked = result.isError === true || /denied|outside|not allowed/i.test(toolText(result));
  } catch {
    blocked = true;
  }
  console.log(`\nSandbox: leer fuera de la carpeta permitida ${blocked ? "BLOQUEADO (correcto)" : "PERMITIDO (¡fallo de seguridad!)"}`);
  process.exitCode = blocked ? 0 : 1;
} catch (error) {
  console.error("Fallo al verificar el servidor MCP:", error.message);
  process.exitCode = 1;
} finally {
  server.close();
}
