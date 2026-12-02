// Test del propio banco de pruebas: si no distingue una solución buena de una mala, no mide nada.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const EX = resolve("docs/ai/ejercicios");
const MODULES = ["parseQuickAdd", "sortTasks", "debounce", "history"];

function runSpec(candidatesDir, moduleName) {
  // NODE_TEST_CONTEXT lo define el ejecutor de tests padre; si se hereda, el hijo no imprime el informe TAP.
  const { NODE_TEST_CONTEXT: _ignored, ...cleanEnv } = process.env;
  const r = spawnSync(process.execPath, ["--test", "--test-reporter=tap", resolve(`test/ai/specs/${moduleName}.spec.mjs`)], {
    env: { ...cleanEnv, CANDIDATES: resolve(EX, candidatesDir), NODE_NO_WARNINGS: "1" },
    encoding: "utf8",
  });
  const out = r.stdout + r.stderr;
  const num = (label) => Number(out.match(new RegExp(`# ${label} (\\d+)`))?.[1] ?? NaN);
  return { pass: num("pass"), fail: num("fail"), total: num("tests") };
}

for (const mod of MODULES) {
  test(`${mod}: la solución de referencia pasa todos los tests`, () => {
    const r = runSpec("candidatos/claude", mod);
    assert.ok(r.total > 0, "el spec no ejecutó ningún test");
    assert.equal(r.fail, 0);
    assert.equal(r.pass, r.total);
  });

  test(`${mod}: el control negativo falla al menos un test`, () => {
    const r = runSpec("candidatos/_control-negativo", mod);
    assert.ok(r.total > 0);
    assert.ok(r.fail > 0, "el banco no detecta una implementación incorrecta");
  });
}
