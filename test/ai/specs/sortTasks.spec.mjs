import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCandidate } from "./load.mjs";

const mod = await loadCandidate("sortTasks");
const fn = mod?.sortTasks;
const need = () => assert.equal(typeof fn, "function", "no existe export sortTasks (o el módulo no carga)");

const t = (id, title, priority, createdAt, completed = false) => ({ id, title, priority, createdAt, completed });
const ids = (arr) => arr.map((x) => x.id);

test("priority: high > medium > low y a igualdad la más reciente", () => {
  need();
  const tasks = [t("a", "a", "low", 1), t("b", "b", "high", 1), t("c", "c", "high", 5), t("d", "d", "medium", 3)];
  assert.deepEqual(ids(fn(tasks, "priority")), ["c", "b", "d", "a"]);
});

test("date: la más reciente primero", () => {
  need();
  const tasks = [t("a", "a", "low", 1), t("b", "b", "low", 9), t("c", "c", "low", 5)];
  assert.deepEqual(ids(fn(tasks, "date")), ["b", "c", "a"]);
});

test("alpha: sin distinguir mayúsculas ni tildes (orden español)", () => {
  need();
  const tasks = [t("1", "zorro", "low", 1), t("2", "Árbol", "low", 1), t("3", "abeja", "low", 1), t("4", "Ñu", "low", 1)];
  assert.deepEqual(ids(fn(tasks, "alpha")), ["3", "2", "4", "1"]);
});

test("las completadas van al final conservando el criterio", () => {
  need();
  const tasks = [t("a", "a", "high", 9, true), t("b", "b", "low", 1), t("c", "c", "high", 3, true), t("d", "d", "medium", 2)];
  assert.deepEqual(ids(fn(tasks, "priority")), ["d", "b", "a", "c"]);
});

test("no muta el array recibido", () => {
  need();
  const tasks = [t("a", "b", "low", 1), t("b", "a", "high", 2)];
  const copy = structuredClone(tasks);
  fn(tasks, "alpha");
  assert.deepEqual(tasks, copy);
});

test("modo desconocido lanza Error", () => {
  need();
  assert.throws(() => fn([], "random"), Error);
});

test("lista vacía devuelve lista vacía", () => {
  need();
  assert.deepEqual(fn([], "date"), []);
});
