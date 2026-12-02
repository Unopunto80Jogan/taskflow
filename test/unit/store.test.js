import { test } from "node:test";
import assert from "node:assert/strict";
import { createStorage } from "../../public/js/infra/storage.js";
import { createStore } from "../../public/js/state/store.js";
import { ValidationError } from "../../public/js/domain/validation.js";

function memoryBackend(initial = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, String(v)), data };
}

/** Store con ids y reloj deterministas. */
function makeStore(backend = memoryBackend()) {
  let n = 0;
  const storage = createStorage(backend);
  const store = createStore({ storage, deps: { generateId: () => `id${++n}`, now: () => 1000 + n } });
  return { store, backend, storage };
}

test("arranca vacío si no hay datos", () => {
  const { store } = makeStore();
  assert.deepEqual(store.getState(), { tasks: [], criteria: { status: "all", priority: "all", query: "" }, editingId: null, lastAddedId: null });
});

test("arranca con las tareas guardadas y descarta las corruptas (datos no fiables)", () => {
  const good = { id: "a", title: "ok", completed: false, priority: "low", createdAt: 1 };
  const { store } = makeStore(memoryBackend({ "taskflow.tasks.v1": JSON.stringify([good, { id: 5 }, null]) }));
  assert.deepEqual(store.getState().tasks, [good]);
});

test("addTask añade al principio, marca lastAddedId y persiste", () => {
  const { store, storage } = makeStore();
  const first = store.addTask("uno", "high");
  const second = store.addTask("dos");
  assert.deepEqual(store.getState().tasks.map((t) => t.title), ["dos", "uno"]);
  assert.equal(store.getState().lastAddedId, second.id);
  assert.equal(first.priority, "high");
  assert.deepEqual(storage.load().map((t) => t.title), ["dos", "uno"]);
});

test("addTask con título inválido lanza ValidationError y NO cambia el estado ni persiste", () => {
  const { store, backend } = makeStore();
  const before = store.getState();
  assert.throws(() => store.addTask("   "), ValidationError);
  assert.equal(store.getState(), before, "el estado debe ser el mismo objeto");
  assert.equal(backend.data.size, 0, "no debe haberse escrito nada");
});

test("toggleTask, removeTask y clearCompleted actualizan y persisten", () => {
  const { store, storage } = makeStore();
  const a = store.addTask("a");
  store.addTask("b");
  store.toggleTask(a.id);
  assert.equal(store.getState().tasks.find((t) => t.id === a.id).completed, true);
  assert.equal(store.getState().lastAddedId, null);
  store.clearCompleted();
  assert.deepEqual(store.getState().tasks.map((t) => t.title), ["b"]);
  store.removeTask(store.getState().tasks[0].id);
  assert.deepEqual(storage.load(), []);
});

test("setStatus cambia el filtro, no persiste las tareas y ignora valores inválidos", () => {
  const { store, backend } = makeStore();
  store.setStatus("pending");
  assert.equal(store.getState().criteria.status, "pending");
  assert.equal(backend.data.size, 0, "cambiar de filtro no debe escribir en el almacenamiento");
  store.setStatus("inventado");
  assert.equal(store.getState().criteria.status, "pending");
});

// ---------------------------------------------------------------- filtros y búsqueda
test("setPriorityFilter acepta all y las tres prioridades, e ignora el resto", () => {
  const { store } = makeStore();
  store.setPriorityFilter("high");
  assert.equal(store.getState().criteria.priority, "high");
  store.setPriorityFilter("all");
  assert.equal(store.getState().criteria.priority, "all");
  store.setPriorityFilter("urgente");
  store.setPriorityFilter(undefined);
  assert.equal(store.getState().criteria.priority, "all");
});

test("setQuery guarda el texto, lo limita a 120 caracteres e ignora lo que no es texto", () => {
  const { store } = makeStore();
  store.setQuery("pan");
  assert.equal(store.getState().criteria.query, "pan");
  store.setQuery("x".repeat(500));
  assert.equal(store.getState().criteria.query.length, 120);
  store.setQuery(42);
  store.setQuery(null);
  assert.equal(store.getState().criteria.query.length, 120, "los valores que no son texto no cambian nada");
});

test("los criterios son independientes: cambiar uno conserva los demás", () => {
  const { store } = makeStore();
  store.setStatus("pending");
  store.setPriorityFilter("high");
  store.setQuery("luz");
  assert.deepEqual(store.getState().criteria, { status: "pending", priority: "high", query: "luz" });
});

test("clearFilters restablece todos los criterios y no toca las tareas", () => {
  const { store } = makeStore();
  store.addTask("a");
  store.setStatus("completed");
  store.setPriorityFilter("low");
  store.setQuery("zz");
  store.clearFilters();
  assert.deepEqual(store.getState().criteria, { status: "all", priority: "all", query: "" });
  assert.equal(store.getState().tasks.length, 1);
});

// ---------------------------------------------------------------- edición
test("startEdit abre la edición de una tarea existente e ignora ids inexistentes", () => {
  const { store } = makeStore();
  const task = store.addTask("a");
  store.startEdit("no-existe");
  assert.equal(store.getState().editingId, null);
  store.startEdit(task.id);
  assert.equal(store.getState().editingId, task.id);
});

test("cancelEdit cierra el editor sin cambiar las tareas ni persistir", () => {
  const { store, backend } = makeStore();
  const task = store.addTask("a");
  const before = JSON.stringify([...backend.data]);
  store.startEdit(task.id);
  store.cancelEdit();
  assert.equal(store.getState().editingId, null);
  assert.equal(JSON.stringify([...backend.data]), before);
});

test("saveEdit actualiza la tarea, cierra el editor y persiste", () => {
  const { store, storage } = makeStore();
  const task = store.addTask("viejo", "low");
  store.startEdit(task.id);
  store.saveEdit(task.id, { title: "  nuevo  ", priority: "high" });
  const saved = store.getState().tasks[0];
  assert.equal(saved.title, "nuevo");
  assert.equal(saved.priority, "high");
  assert.equal(store.getState().editingId, null);
  assert.equal(storage.load()[0].title, "nuevo");
});

test("saveEdit con datos inválidos lanza, NO cambia el estado y el editor sigue abierto", () => {
  const { store, backend } = makeStore();
  const task = store.addTask("a");
  store.startEdit(task.id);
  const before = store.getState();
  const written = JSON.stringify([...backend.data]);
  assert.throws(() => store.saveEdit(task.id, { title: "   " }), ValidationError);
  assert.equal(store.getState(), before, "el estado debe ser el mismo objeto");
  assert.equal(store.getState().editingId, task.id);
  assert.equal(JSON.stringify([...backend.data]), written, "no debe haberse persistido nada");
});

test("cambiar cualquier filtro o búsqueda cancela la edición abierta", () => {
  for (const change of [(s) => s.setStatus("pending"), (s) => s.setPriorityFilter("high"), (s) => s.setQuery("x"), (s) => s.clearFilters()]) {
    const { store } = makeStore();
    const task = store.addTask("a");
    store.startEdit(task.id);
    change(store);
    assert.equal(store.getState().editingId, null);
  }
});

test("eliminar la tarea en edición cierra el editor; eliminar otra no", () => {
  const { store } = makeStore();
  const a = store.addTask("a");
  const b = store.addTask("b");
  store.startEdit(a.id);
  store.removeTask(b.id);
  assert.equal(store.getState().editingId, a.id);
  store.removeTask(a.id);
  assert.equal(store.getState().editingId, null);
});

test("borrar completadas cierra el editor solo si la tarea en edición era completada", () => {
  const { store } = makeStore();
  const done = store.addTask("hecha");
  const pending = store.addTask("pendiente");
  store.toggleTask(done.id);
  store.startEdit(pending.id);
  store.clearCompleted();
  assert.equal(store.getState().editingId, pending.id);
  store.toggleTask(pending.id);
  store.startEdit(pending.id);
  store.clearCompleted();
  assert.equal(store.getState().editingId, null);
});

test("los suscriptores reciben cada cambio y pueden darse de baja", () => {
  const { store } = makeStore();
  const seen = [];
  const unsubscribe = store.subscribe((state) => seen.push(state.tasks.length));
  store.addTask("a");
  store.addTask("b");
  unsubscribe();
  store.addTask("c");
  assert.deepEqual(seen, [1, 2]);
});

test("el estado es inmutable: cada cambio crea un objeto nuevo y los anteriores no se alteran", () => {
  const { store } = makeStore();
  const empty = store.getState();
  store.addTask("a");
  assert.notEqual(store.getState(), empty);
  assert.equal(empty.tasks.length, 0);
});

test("un fallo del almacenamiento no rompe el estado en memoria", (t) => {
  t.mock.method(console, "error", () => {});
  const backend = { getItem: () => null, setItem: () => { throw new Error("cuota"); } };
  const store = createStore({ storage: createStorage(backend) });
  store.addTask("sigue funcionando");
  assert.equal(store.getState().tasks.length, 1);
});
