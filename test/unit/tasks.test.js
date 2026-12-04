import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_CRITERIA,
  filterTasks,
  getStats,
  hasActiveCriteria,
  isStatusFilter,
  isTask,
  matchesQuery,
  normalizeSearchText,
  sanitizeTasks,
} from "../../public/js/domain/tasks.js";

/** Tarea de prueba con valores por defecto. */
const make = (overrides = {}) => ({ id: "1", title: "tarea", completed: false, priority: "medium", createdAt: 1, ...overrides });


// ---------------------------------------------------------------- inmutabilidad
test("filterTasks, getStats y sanitizeTasks NO mutan sus argumentos", () => {
  const tasks = Object.freeze([Object.freeze(make({ id: "a" })), Object.freeze(make({ id: "b", completed: true }))]);
  // Con objetos congelados, cualquier mutación lanzaría un TypeError en modo estricto (los módulos ES lo son).
  assert.doesNotThrow(() => filterTasks(tasks, { status: "pending", priority: "high", query: "x" }));
  assert.doesNotThrow(() => getStats(tasks));
  assert.doesNotThrow(() => sanitizeTasks(tasks));
  assert.equal(tasks[0].completed, false);
  assert.equal(tasks.length, 2);
});

test("filterTasks sin criterios devuelve una copia, no la misma referencia", () => {
  const tasks = [make()];
  const result = filterTasks(tasks);
  assert.deepEqual(result, tasks);
  assert.notEqual(result, tasks);
});


test("filterTasks por estado", () => {
  const tasks = [make({ id: "a", completed: true }), make({ id: "b" })];
  assert.deepEqual(filterTasks(tasks, { status: "completed" }).map((t) => t.id), ["a"]);
  assert.deepEqual(filterTasks(tasks, { status: "pending" }).map((t) => t.id), ["b"]);
  assert.equal(filterTasks(tasks, { status: "all" }).length, 2);
  assert.equal(filterTasks(tasks, { status: /** @type {any} */ ("desconocido") }).length, 2);
});

// ---------------------------------------------------------------- filtro por prioridad y búsqueda
const sample = [
  make({ id: "1", title: "Comprar pan", priority: "low" }),
  make({ id: "2", title: "Estudiar Árbol binario", priority: "high" }),
  make({ id: "3", title: "Pagar la luz", priority: "high", completed: true }),
  make({ id: "4", title: "Llamar al médico", priority: "medium" }),
];
const ids = (tasks) => tasks.map((t) => t.id);

test("filterTasks por prioridad", () => {
  assert.deepEqual(ids(filterTasks(sample, { priority: "high" })), ["2", "3"]);
  assert.deepEqual(ids(filterTasks(sample, { priority: "low" })), ["1"]);
  assert.equal(filterTasks(sample, { priority: "all" }).length, 4);
});

test("normalizeSearchText quita tildes, mayúsculas y espacios sobrantes", () => {
  assert.equal(normalizeSearchText("  ÁRBOL   Niño  "), "arbol nino");
  assert.equal(normalizeSearchText(null), "");
  assert.equal(normalizeSearchText(undefined), "");
});

test("matchesQuery: sin tildes ni mayúsculas y con todas las palabras en cualquier orden", () => {
  const task = { title: "Estudiar Árbol binario" };
  assert.equal(matchesQuery(task, "arbol"), true);
  assert.equal(matchesQuery(task, "ÁRBOL"), true);
  assert.equal(matchesQuery(task, "binario arbol"), true, "el orden no importa");
  assert.equal(matchesQuery(task, "arbol grafo"), false, "deben estar TODAS las palabras");
  assert.equal(matchesQuery(task, ""), true, "búsqueda vacía coincide con todo");
  assert.equal(matchesQuery(task, "   "), true);
  assert.equal(matchesQuery(task, "estu"), true, "coincide por fragmento");
});

test("filterTasks por búsqueda de texto", () => {
  assert.deepEqual(ids(filterTasks(sample, { query: "arbol" })), ["2"]);
  assert.deepEqual(ids(filterTasks(sample, { query: "la" })), ["3", "4"]);
  assert.deepEqual(ids(filterTasks(sample, { query: "zzz" })), []);
});

test("filterTasks combina estado, prioridad y texto (se cumplen TODOS a la vez)", () => {
  assert.deepEqual(ids(filterTasks(sample, { status: "pending", priority: "high" })), ["2"]);
  assert.deepEqual(ids(filterTasks(sample, { status: "completed", priority: "high", query: "luz" })), ["3"]);
  assert.deepEqual(ids(filterTasks(sample, { status: "pending", priority: "high", query: "luz" })), []);
});

test("hasActiveCriteria detecta cualquier filtro activo", () => {
  assert.equal(hasActiveCriteria(DEFAULT_CRITERIA), false);
  assert.equal(hasActiveCriteria({ status: "pending" }), true);
  assert.equal(hasActiveCriteria({ priority: "low" }), true);
  assert.equal(hasActiveCriteria({ query: "x" }), true);
  assert.equal(hasActiveCriteria({ query: "   " }), false, "una búsqueda solo con espacios no filtra");
});


test("isStatusFilter", () => {
  assert.equal(isStatusFilter("pending"), true);
  assert.equal(isStatusFilter("otra"), false);
  assert.equal(isStatusFilter(undefined), false);
});

// ---------------------------------------------------------------- estadísticas
test("getStats con lista vacía no divide entre cero (regresión del fallo B1.2)", () => {
  assert.deepEqual(getStats([]), { total: 0, completed: 0, pending: 0, progress: 0 });
});

test("getStats calcula totales y porcentaje redondeado", () => {
  assert.deepEqual(getStats([make({ completed: true }), make(), make(), make()]), { total: 4, completed: 1, pending: 3, progress: 25 });
  assert.equal(getStats([make({ completed: true }), make({ completed: true }), make()]).progress, 67);
});

// ---------------------------------------------------------------- datos no fiables
test("isTask acepta una tarea válida y rechaza formas incorrectas", () => {
  assert.equal(isTask(make()), true);
  const invalid = [
    null,
    "x",
    [],
    {},
    make({ id: "" }),
    make({ id: 5 }),
    make({ title: "   " }),
    make({ title: "a".repeat(121) }),
    make({ completed: "yes" }),
    make({ priority: "urgent" }),
    make({ createdAt: NaN }),
    make({ createdAt: "1" }),
  ];
  for (const value of invalid) assert.equal(isTask(value), false, JSON.stringify(value));
});

test("sanitizeTasks descarta lo inválido y los ids repetidos y elimina propiedades extra", () => {
  const dirty = [make({ id: "a" }), make({ id: "a", title: "duplicada" }), { basura: true }, null, make({ id: "b", extra: "x" })];
  const clean = sanitizeTasks(dirty);
  assert.deepEqual(clean.map((t) => t.id), ["a", "b"]);
  assert.equal(clean[0].title, "tarea", "se conserva la primera aparición");
  assert.equal("extra" in clean[1], false);
});

test("sanitizeTasks devuelve [] si la entrada no es un array", () => {
  for (const value of [null, undefined, "x", 3, {}]) assert.deepEqual(sanitizeTasks(value), []);
});
