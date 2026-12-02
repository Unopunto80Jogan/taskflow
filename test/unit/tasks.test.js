import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clearCompleted,
  createTask,
  filterTasks,
  getStats,
  isStatusFilter,
  isTask,
  removeTask,
  sanitizeTasks,
  toggleTask,
} from "../../public/js/domain/tasks.js";
import { ValidationError } from "../../public/js/domain/validation.js";

/** Tarea de prueba con valores por defecto. */
const make = (overrides = {}) => ({ id: "1", title: "tarea", completed: false, priority: "medium", createdAt: 1, ...overrides });

// ---------------------------------------------------------------- createTask
test("createTask crea una tarea con id y fecha inyectados (determinista)", () => {
  const task = createTask("  Estudiar  ", "high", { generateId: () => "fijo", now: () => 123 });
  assert.deepEqual(task, { id: "fijo", title: "Estudiar", completed: false, priority: "high", createdAt: 123 });
});

test("createTask genera ids únicos por defecto", () => {
  const ids = new Set(Array.from({ length: 200 }, () => createTask("x").id));
  assert.equal(ids.size, 200);
});

test("createTask lanza ValidationError si el título es inválido", () => {
  assert.throws(() => createTask("   "), ValidationError);
  assert.throws(() => createTask("a".repeat(121)), ValidationError);
});

test("createTask corrige prioridades inválidas a medium", () => {
  assert.equal(createTask("x", "urgente").priority, "medium");
  assert.equal(createTask("x").priority, "medium");
});

// ---------------------------------------------------------------- inmutabilidad
test("toggleTask, removeTask, clearCompleted y filterTasks NO mutan el array de entrada", () => {
  const tasks = Object.freeze([Object.freeze(make({ id: "a" })), Object.freeze(make({ id: "b", completed: true }))]);
  // Con objetos congelados, cualquier mutación lanzaría un TypeError en modo estricto (los módulos ES lo son).
  assert.doesNotThrow(() => toggleTask(tasks, "a"));
  assert.doesNotThrow(() => removeTask(tasks, "a"));
  assert.doesNotThrow(() => clearCompleted(tasks));
  assert.doesNotThrow(() => filterTasks(tasks, "pending"));
  assert.equal(tasks[0].completed, false);
  assert.equal(tasks.length, 2);
});

test("filterTasks('all') devuelve una copia, no la misma referencia", () => {
  const tasks = [make()];
  const result = filterTasks(tasks, "all");
  assert.deepEqual(result, tasks);
  assert.notEqual(result, tasks);
});

// ---------------------------------------------------------------- operaciones
test("toggleTask invierte solo la tarea indicada (y es reversible)", () => {
  const tasks = [make({ id: "a" }), make({ id: "b" })];
  const once = toggleTask(tasks, "a");
  assert.deepEqual(once.map((t) => t.completed), [true, false]);
  assert.deepEqual(toggleTask(once, "a"), tasks);
});

test("toggleTask con un id inexistente no cambia nada", () => {
  const tasks = [make({ id: "a" })];
  assert.deepEqual(toggleTask(tasks, "zzz"), tasks);
});

test("removeTask con un id inexistente NO elimina nada (regresión del fallo B2 de la comparativa)", () => {
  const tasks = [make({ id: "a" }), make({ id: "b" })];
  assert.deepEqual(removeTask(tasks, "zzz"), tasks);
});

test("removeTask elimina solo la indicada", () => {
  assert.deepEqual(removeTask([make({ id: "a" }), make({ id: "b" })], "a").map((t) => t.id), ["b"]);
});

test("clearCompleted deja solo las pendientes", () => {
  const tasks = [make({ id: "a", completed: true }), make({ id: "b" })];
  assert.deepEqual(clearCompleted(tasks).map((t) => t.id), ["b"]);
});

test("filterTasks por estado", () => {
  const tasks = [make({ id: "a", completed: true }), make({ id: "b" })];
  assert.deepEqual(filterTasks(tasks, "completed").map((t) => t.id), ["a"]);
  assert.deepEqual(filterTasks(tasks, "pending").map((t) => t.id), ["b"]);
  assert.equal(filterTasks(tasks, "all").length, 2);
  assert.equal(filterTasks(tasks, /** @type {any} */ ("desconocido")).length, 2);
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
