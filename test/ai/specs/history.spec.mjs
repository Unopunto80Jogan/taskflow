import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCandidate } from "./load.mjs";

const mod = await loadCandidate("history");
const fn = mod?.createHistory;
const need = () => assert.equal(typeof fn, "function", "no existe export createHistory (o el módulo no carga)");

test("empieza con el estado inicial y sin nada que deshacer ni rehacer", () => {
  need();
  const h = fn("a");
  assert.equal(h.current(), "a");
  assert.equal(h.canUndo(), false);
  assert.equal(h.canRedo(), false);
});

test("push cambia el estado actual y permite deshacer", () => {
  need();
  const h = fn("a");
  h.push("b");
  assert.equal(h.current(), "b");
  assert.equal(h.canUndo(), true);
});

test("undo vuelve al estado anterior y habilita redo", () => {
  need();
  const h = fn("a");
  h.push("b");
  h.push("c");
  assert.equal(h.undo(), "b");
  assert.equal(h.current(), "b");
  assert.equal(h.canRedo(), true);
  assert.equal(h.undo(), "a");
  assert.equal(h.canUndo(), false);
});

test("redo rehace lo deshecho, en orden", () => {
  need();
  const h = fn("a");
  h.push("b");
  h.push("c");
  h.undo();
  h.undo();
  assert.equal(h.redo(), "b");
  assert.equal(h.redo(), "c");
  assert.equal(h.canRedo(), false);
});

test("undo y redo sin nada que deshacer o rehacer no cambian el estado y no lanzan", () => {
  need();
  const h = fn("a");
  assert.equal(h.undo(), "a");
  assert.equal(h.redo(), "a");
  assert.equal(h.current(), "a");
});

test("un push nuevo tras un undo descarta el futuro (rama de redo)", () => {
  need();
  const h = fn("a");
  h.push("b");
  h.push("c");
  h.undo();
  h.push("x");
  assert.equal(h.canRedo(), false);
  assert.equal(h.current(), "x");
  assert.equal(h.undo(), "b");
});

test("push de un valor idéntico (===) al actual se ignora", () => {
  need();
  const h = fn("a");
  h.push("a");
  assert.equal(h.canUndo(), false);
  const obj = { n: 1 };
  const h2 = fn(obj);
  h2.push(obj);
  assert.equal(h2.canUndo(), false);
  h2.push({ n: 1 });
  assert.equal(h2.canUndo(), true, "un objeto distinto aunque igual en contenido SÍ se registra");
});

test("el límite descarta los estados más antiguos", () => {
  need();
  const h = fn(0, { limit: 3 });
  for (const n of [1, 2, 3, 4, 5]) h.push(n);
  const seen = [];
  while (h.canUndo()) seen.push(h.undo());
  assert.deepEqual(seen, [4, 3, 2], "solo se pueden deshacer 3 pasos");
  assert.equal(h.current(), 2);
});

test("el límite por defecto es 50", () => {
  need();
  const h = fn(0);
  for (let i = 1; i <= 80; i++) h.push(i);
  let steps = 0;
  while (h.canUndo()) {
    h.undo();
    steps++;
  }
  assert.equal(steps, 50);
});

test("valida el límite: entero mayor o igual que 1", () => {
  need();
  for (const bad of [0, -1, 1.5, NaN, Infinity, "3"]) {
    assert.throws(() => fn("a", { limit: bad }), RangeError, `limit ${String(bad)}`);
  }
  assert.doesNotThrow(() => fn("a", { limit: 1 }));
});

test("con límite 1 solo se puede deshacer un paso", () => {
  need();
  const h = fn("a", { limit: 1 });
  h.push("b");
  h.push("c");
  assert.equal(h.undo(), "b");
  assert.equal(h.canUndo(), false);
});

test("redo sigue disponible tras deshacer aunque se hubiera llegado al límite", () => {
  need();
  const h = fn(0, { limit: 2 });
  h.push(1);
  h.push(2);
  h.push(3);
  h.undo();
  h.undo();
  assert.equal(h.redo(), 2);
  assert.equal(h.redo(), 3);
});

test("las instancias son independientes", () => {
  need();
  const a = fn("x");
  const b = fn("x");
  a.push("y");
  assert.equal(b.current(), "x");
  assert.equal(b.canUndo(), false);
});
