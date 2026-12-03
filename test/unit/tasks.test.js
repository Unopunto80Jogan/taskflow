import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_CRITERIA,
  clearCompleted,
  createTask,
  exportTasks,
  filterTasks,
  getStats,
  hasActiveCriteria,
  isStatusFilter,
  isTask,
  matchesQuery,
  normalizeSearchText,
  removeTask,
  sanitizeTasks,
  toggleTask,
  updateTask,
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

test("filterTasks sin criterios devuelve una copia, no la misma referencia", () => {
  const tasks = [make()];
  const result = filterTasks(tasks);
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

// ---------------------------------------------------------------- edición
test("updateTask cambia título y prioridad y conserva el resto", () => {
  const tasks = [make({ id: "a", completed: true, createdAt: 9 }), make({ id: "b" })];
  const [edited, other] = updateTask(tasks, "a", { title: "  Nuevo   título ", priority: "high" });
  assert.deepEqual(edited, { id: "a", title: "Nuevo título", completed: true, priority: "high", createdAt: 9 });
  assert.deepEqual(other, tasks[1]);
});

test("updateTask solo aplica las propiedades presentes", () => {
  const tasks = [make({ id: "a", title: "igual", priority: "low" })];
  assert.equal(updateTask(tasks, "a", { priority: "high" })[0].title, "igual");
  assert.equal(updateTask(tasks, "a", { title: "otro" })[0].priority, "low");
});

test("updateTask valida el título con las mismas reglas que createTask", () => {
  const tasks = [make({ id: "a" })];
  assert.throws(() => updateTask(tasks, "a", { title: "   " }), ValidationError);
  assert.throws(() => updateTask(tasks, "a", { title: "x".repeat(121) }), ValidationError);
});

test("updateTask rechaza una prioridad inexistente en vez de cambiarla en silencio", () => {
  assert.throws(() => updateTask([make({ id: "a" })], "a", { priority: "urgente" }), /prioridad/i);
});

test("updateTask con un id inexistente devuelve una copia sin cambios", () => {
  const tasks = [make({ id: "a" })];
  const result = updateTask(tasks, "zzz", { title: "x" });
  assert.deepEqual(result, tasks);
  assert.notEqual(result, tasks);
});

test("updateTask no muta el array ni las tareas de entrada", () => {
  const tasks = Object.freeze([Object.freeze(make({ id: "a" }))]);
  assert.doesNotThrow(() => updateTask(tasks, "a", { title: "nuevo", priority: "high" }));
  assert.equal(tasks[0].title, "tarea");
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

// ---------------------------------------------------------------- exportación
test("exportTasks serializa la lista vacía como un array JSON", () => {
  assert.equal(exportTasks([]), "[]");
});

test("exportTasks formatea el JSON con los campos del modelo, en orden y con indentación", () => {
  const json = exportTasks([make({ id: "a", title: 'Pan "integral"', completed: true, priority: "low", createdAt: 5 })]);
  assert.equal(
    json,
    `[
  {
    "id": "a",
    "title": "Pan \\"integral\\"",
    "completed": true,
    "priority": "low",
    "createdAt": 5
  }
]`
  );
});

test("exportTasks no muta la entrada, conserva el orden y omite propiedades ajenas", () => {
  const tasks = Object.freeze([
    Object.freeze({ ...make({ id: "a", title: "Uno" }), extra: "no" }),
    Object.freeze(make({ id: "b", title: "Dos", completed: true, priority: "high", createdAt: 9 })),
  ]);
  const exported = JSON.parse(exportTasks(tasks));
  assert.deepEqual(exported, [
    { id: "a", title: "Uno", completed: false, priority: "medium", createdAt: 1 },
    { id: "b", title: "Dos", completed: true, priority: "high", createdAt: 9 },
  ]);
  assert.equal(tasks[0].extra, "no");
  assert.deepEqual(sanitizeTasks(exported), [
    make({ id: "a", title: "Uno" }),
    make({ id: "b", title: "Dos", completed: true, priority: "high", createdAt: 9 }),
  ]);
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
