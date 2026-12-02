// La configuración MCP de Cursor debe ser JSON válido y apuntar a archivos que existen.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const config = JSON.parse(readFileSync(".cursor/mcp.json", "utf8"));

test("declara al menos un servidor y cada uno tiene command y args", () => {
  const servers = Object.entries(config.mcpServers ?? {});
  assert.ok(servers.length > 0);
  for (const [name, server] of servers) {
    assert.equal(typeof server.command, "string", `${name}: falta command`);
    assert.ok(Array.isArray(server.args), `${name}: args debe ser un array`);
  }
});

test("los servidores lanzados con node apuntan a un script que existe", () => {
  for (const [name, server] of Object.entries(config.mcpServers)) {
    if (server.command !== "node") continue;
    assert.ok(existsSync(resolve(server.args[0])), `${name}: no existe ${server.args[0]} (¿falta npm install?)`);
  }
});

test("no contiene secretos escritos en el archivo (claves o tokens)", () => {
  const text = JSON.stringify(config);
  assert.doesNotMatch(text, /(sk-[A-Za-z0-9]{10,}|ghp_[A-Za-z0-9]{10,}|github_pat_|Bearer\s+[A-Za-z0-9])/);
});
