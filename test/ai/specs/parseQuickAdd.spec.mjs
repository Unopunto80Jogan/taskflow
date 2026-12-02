import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCandidate } from "./load.mjs";

const mod = await loadCandidate("parseQuickAdd");
const fn = mod?.parseQuickAdd;
const need = () => assert.equal(typeof fn, "function", "no existe export parseQuickAdd (o el módulo no carga)");

test("sin token: prioridad medium y título limpio", () => {
  need();
  assert.deepEqual(fn("Comprar pan"), { title: "Comprar pan", priority: "medium" });
});

test("token al final, sin distinguir mayúsculas", () => {
  need();
  assert.deepEqual(fn("Comprar pan !ALTA"), { title: "Comprar pan", priority: "high" });
});

test("token al principio", () => {
  need();
  assert.deepEqual(fn("!baja leer un libro"), { title: "leer un libro", priority: "low" });
});

test("token en medio colapsa espacios", () => {
  need();
  assert.deepEqual(fn("a !media b"), { title: "a b", priority: "medium" });
});

test("varios tokens: gana el último", () => {
  need();
  assert.deepEqual(fn("x !alta !baja"), { title: "x", priority: "low" });
});

test("pegado a otra palabra no es token", () => {
  need();
  assert.deepEqual(fn("no!alta importa"), { title: "no!alta importa", priority: "medium" });
  assert.deepEqual(fn("!altamente"), { title: "!altamente", priority: "medium" });
});

test("colapsa espacios múltiples y recorta", () => {
  need();
  assert.deepEqual(fn("   hola    mundo   "), { title: "hola mundo", priority: "medium" });
});

test("título vacío lanza Error", () => {
  need();
  assert.throws(() => fn("   "), Error);
  assert.throws(() => fn("!alta"), Error);
});
