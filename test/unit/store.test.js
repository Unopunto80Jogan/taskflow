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
  assert.deepEqual(store.getState(), { tasks: [], status: "all", lastAddedId: null });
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
  assert.equal(store.getState().status, "pending");
  assert.equal(backend.data.size, 0, "cambiar de filtro no debe escribir en el almacenamiento");
  store.setStatus("inventado");
  assert.equal(store.getState().status, "pending");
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
