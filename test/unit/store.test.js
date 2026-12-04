// Almacén de estado asíncrono: sincronización con el servidor, estados de red y errores.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../../public/js/api/client.js";
import { MAX_TITLE_LENGTH, ValidationError } from "../../public/js/domain/validation.js";
import { createStore } from "../../public/js/state/store.js";

const task = (overrides = {}) => ({ id: "t1", title: "A", completed: false, priority: "medium", createdAt: 1, ...overrides });

/**
 * API en memoria que hace de servidor. Cada método puede configurarse para fallar o para esperar una "puerta"
 * (así se controla el orden de las respuestas y se prueba el estado mientras hay peticiones en curso).
 */
function fakeApi(initial = []) {
  let tasks = [...initial];
  let n = 0;
  const calls = [];
  const failures = new Map(); // método -> error a lanzar (una vez)
  const gates = []; // puertas pendientes
  let gateNext = false;
  let credits = 0; // liberaciones pedidas antes de que la petición llegue a la puerta

  async function run(name, args, action) {
    calls.push([name, ...args]);
    if (gateNext) {
      gateNext = false;
      if (credits > 0) credits -= 1;
      else await new Promise((resolve) => gates.push(resolve));
    }
    if (failures.has(name)) {
      const error = failures.get(name);
      failures.delete(name);
      throw error;
    }
    return action();
  }

  return {
    calls,
    get tasks() {
      return tasks;
    },
    failNext(name, error) {
      failures.set(name, error);
    },
    /** La PRÓXIMA petición no responde hasta que se llame a `release()`. */
    holdNext() {
      gateNext = true;
    },
    release() {
      const open = gates.shift();
      if (open) open();
      else credits += 1;
    },
    listTasks: () => run("listTasks", [], () => tasks.map((t) => ({ ...t }))),
    createTask: (body) =>
      run("createTask", [body], () => {
        const created = { id: `n${++n}`, completed: false, createdAt: n, ...body };
        tasks = [created, ...tasks];
        return { ...created };
      }),
    updateTask: (id, changes) =>
      run("updateTask", [id, changes], () => {
        const index = tasks.findIndex((t) => t.id === id);
        if (index === -1) throw new ApiError("no existe", { status: 404, code: "NOT_FOUND" });
        tasks[index] = { ...tasks[index], ...changes };
        return { ...tasks[index] };
      }),
    deleteTask: (id) =>
      run("deleteTask", [id], () => {
        if (!tasks.some((t) => t.id === id)) throw new ApiError("no existe", { status: 404, code: "NOT_FOUND" });
        tasks = tasks.filter((t) => t.id !== id);
      }),
    clearCompleted: () =>
      run("clearCompleted", [], () => {
        tasks = tasks.filter((t) => !t.completed);
      }),
  };
}

async function setup(initial = []) {
  const api = fakeApi(initial);
  const store = createStore({ api });
  await store.load();
  api.calls.length = 0; // los tests empiezan a contar desde después de la carga inicial
  return { api, store };
}
const tick = () => new Promise((resolve) => setImmediate(resolve));
const ids = (store) => store.getState().tasks.map((t) => t.id);
const serverError = () => new ApiError("El servidor ha tenido un problema. Inténtalo de nuevo en unos minutos.", { status: 500, code: "INTERNAL_ERROR" });
const networkError = () => new ApiError("No se pudo conectar con el servidor.", { status: 0, code: "NETWORK_ERROR" });

// --- Carga inicial -------------------------------------------------------------------------------------------

test("estado inicial: sin pedir nada todavía", () => {
  const store = createStore({ api: fakeApi() });
  assert.deepEqual(store.getState(), {
    tasks: [],
    status: "idle",
    busy: false,
    error: null,
    criteria: { status: "all", priority: "all", query: "", label: "all" },
    editingId: null,
    lastAddedId: null,
    view: "list",
    monthOffset: 0,
    notice: null,
  });
});

test("load: pasa por loading y termina en ready con las tareas del servidor", async () => {
  const api = fakeApi([task({ id: "a" }), task({ id: "b" })]);
  const store = createStore({ api });
  const seen = [];
  store.subscribe((s) => seen.push(s.status));
  assert.equal(await store.load(), true);
  assert.deepEqual(seen, ["loading", "ready"]);
  assert.deepEqual(ids(store), ["a", "b"]);
  assert.equal(store.getState().error, null);
});

test("load: los datos del servidor son entrada no fiable y se sanean (formas incorrectas e ids repetidos)", async () => {
  const api = fakeApi();
  api.listTasks = async () => [task({ id: "ok" }), { id: 5, title: "mal" }, null, "texto", task({ id: "ok", title: "repetida" }), task({ id: "x", priority: "extrema" })];
  const store = createStore({ api });
  await store.load();
  assert.deepEqual(ids(store), ["ok"]);
});

test("load: si falla, estado error con un mensaje y reintentable; y reintentar funciona", async () => {
  const api = fakeApi([task({ id: "a" })]);
  api.failNext("listTasks", networkError());
  const store = createStore({ api });
  assert.equal(await store.load(), false);
  assert.equal(store.getState().status, "error");
  assert.deepEqual(store.getState().error, { message: "No se pudo conectar con el servidor.", retryable: true });
  assert.deepEqual(ids(store), []);
  // Reintentar
  assert.equal(await store.load(), true);
  assert.equal(store.getState().status, "ready");
  assert.equal(store.getState().error, null);
  assert.deepEqual(ids(store), ["a"]);
});

test("load: un 4xx no es reintentable", async () => {
  const api = fakeApi();
  api.failNext("listTasks", new ApiError("prohibido", { status: 403, code: "FORBIDDEN" }));
  const store = createStore({ api });
  await store.load();
  assert.equal(store.getState().error.retryable, false);
});

test("un fallo que no es de red (un bug) se muestra como error inesperado, sin romper nada", async () => {
  const api = fakeApi();
  api.listTasks = async () => {
    throw new TypeError("undefined is not a function");
  };
  const store = createStore({ api });
  assert.equal(await store.load(), false);
  assert.match(store.getState().error.message, /error inesperado/);
  assert.ok(!store.getState().error.message.includes("undefined is not a function"));
  assert.equal(store.getState().error.retryable, false);
});

// --- addTask -------------------------------------------------------------------------------------------------

test("addTask: valida SIN llamar a la red y lanza ValidationError; el estado no cambia", async () => {
  const { api, store } = await setup();
  await assert.rejects(async () => store.addTask("   ", "low"), ValidationError);
  await assert.rejects(async () => store.addTask("a".repeat(MAX_TITLE_LENGTH + 1), "low"), ValidationError);
  assert.equal(api.calls.length, 0, "ninguna petición");
  assert.deepEqual(ids(store), []);
  assert.equal(store.getState().busy, false);
});

test("addTask: envía el título normalizado y la prioridad corregida, y pone la tarea la primera", async () => {
  const { api, store } = await setup([task({ id: "vieja" })]);
  assert.equal(await store.addTask("  Estudiar   Flexbox ", "extrema"), true);
  assert.deepEqual(api.calls, [["createTask", { title: "Estudiar Flexbox", priority: "medium" }]]);
  assert.equal(store.getState().tasks[0].title, "Estudiar Flexbox");
  assert.deepEqual(ids(store), ["n1", "vieja"]);
  assert.equal(store.getState().lastAddedId, "n1");
});

test("addTask: si el servidor falla, no se añade nada y se informa del error", async () => {
  const { api, store } = await setup();
  api.failNext("createTask", serverError());
  assert.equal(await store.addTask("A", "low"), false);
  assert.deepEqual(ids(store), []);
  assert.equal(store.getState().error.retryable, true);
  assert.equal(store.getState().busy, false);
});

test("addTask: una respuesta con una tarea mal formada se rechaza", async () => {
  const { api, store } = await setup();
  api.createTask = async () => ({ id: 1, title: null });
  assert.equal(await store.addTask("A", "low"), false);
  assert.deepEqual(ids(store), []);
  assert.match(store.getState().error.message, /formato que no se entiende/);
});

test("addTask: el error anterior se borra al empezar una operación nueva", async () => {
  const { api, store } = await setup();
  api.failNext("createTask", serverError());
  await store.addTask("A", "low");
  assert.notEqual(store.getState().error, null);
  await store.addTask("B", "low");
  assert.equal(store.getState().error, null);
});

// --- toggleTask ----------------------------------------------------------------------------------------------

test("toggleTask: PATCH con completed invertido y la tarea se reemplaza por la que devuelve el servidor", async () => {
  const { api, store } = await setup([task({ id: "a" }), task({ id: "b" })]);
  assert.equal(await store.toggleTask("a"), true);
  assert.deepEqual(api.calls, [["updateTask", "a", { completed: true }]]);
  assert.equal(store.getState().tasks[0].completed, true);
  assert.equal(store.getState().tasks[1].completed, false);
  await store.toggleTask("a");
  assert.equal(api.calls[1][2].completed, false, "es reversible");
});

test("toggleTask con un id que no existe no llama a la red", async () => {
  const { api, store } = await setup([task({ id: "a" })]);
  assert.equal(await store.toggleTask("nope"), false);
  assert.equal(api.calls.length, 0);
});

test("toggleTask: si el servidor falla, la tarea conserva su estado anterior", async () => {
  const { api, store } = await setup([task({ id: "a" })]);
  api.failNext("updateTask", networkError());
  assert.equal(await store.toggleTask("a"), false);
  assert.equal(store.getState().tasks[0].completed, false);
  assert.equal(store.getState().error.retryable, true);
});

test("un 404 (otra pestaña la borró) avisa y vuelve a pedir la lista para resincronizar", async () => {
  const { api, store } = await setup([task({ id: "a" })]);
  // Otra pestaña borra la tarea por su cuenta
  await api.deleteTask("a");
  api.calls.length = 0;
  assert.equal(await store.toggleTask("a"), false);
  assert.deepEqual(api.calls.map((c) => c[0]), ["updateTask", "listTasks"]);
  assert.deepEqual(ids(store), [], "la lista ya refleja la realidad");
  assert.match(store.getState().error.message, /ya no existe/);
  assert.equal(store.getState().error.retryable, false);
});

test("si tras un 404 la resincronización también falla, se informa del error de red y no se pierde lo que había", async () => {
  const { api, store } = await setup([task({ id: "a" })]);
  await api.deleteTask("a"); // otra pestaña la borra
  api.failNext("listTasks", networkError()); // y justo después se cae la red
  api.calls.length = 0;
  assert.equal(await store.toggleTask("a"), false);
  assert.deepEqual(api.calls.map((c) => c[0]), ["updateTask", "listTasks"]);
  assert.deepEqual(store.getState().error, { message: "No se pudo conectar con el servidor.", retryable: true });
  assert.deepEqual(ids(store), ["a"], "sin poder resincronizar, se conserva la lista anterior (y se ofrece reintentar)");
  assert.equal(store.getState().busy, false);
});

// --- removeTask / clearCompleted -----------------------------------------------------------------------------

test("removeTask: DELETE y la tarea desaparece; si se estaba editando, se cierra el editor", async () => {
  const { api, store } = await setup([task({ id: "a" }), task({ id: "b" })]);
  store.startEdit("a");
  assert.equal(await store.removeTask("a"), true);
  assert.deepEqual(api.calls, [["deleteTask", "a"]]);
  assert.deepEqual(ids(store), ["b"]);
  assert.equal(store.getState().editingId, null);
});

test("removeTask de otra tarea no cierra el editor abierto", async () => {
  const { store } = await setup([task({ id: "a" }), task({ id: "b" })]);
  store.startEdit("a");
  await store.removeTask("b");
  assert.equal(store.getState().editingId, "a");
});

test("removeTask: si falla se conserva la tarea; si el servidor dice 404, se resincroniza", async () => {
  const { api, store } = await setup([task({ id: "a" })]);
  api.failNext("deleteTask", serverError());
  assert.equal(await store.removeTask("a"), false);
  assert.deepEqual(ids(store), ["a"]);
  await api.deleteTask("a"); // desaparece en el servidor
  assert.equal(await store.removeTask("a"), false);
  assert.deepEqual(ids(store), []);
});

test("clearCompleted: una sola petición y solo quedan las pendientes", async () => {
  const { api, store } = await setup([task({ id: "a", completed: true }), task({ id: "b" }), task({ id: "c", completed: true })]);
  assert.equal(await store.clearCompleted(), true);
  assert.deepEqual(api.calls, [["clearCompleted"]]);
  assert.deepEqual(ids(store), ["b"]);
});

test("clearCompleted cierra el editor solo si la tarea editada desaparece", async () => {
  const { store } = await setup([task({ id: "a", completed: true }), task({ id: "b" })]);
  store.startEdit("a");
  await store.clearCompleted();
  assert.equal(store.getState().editingId, null);
  store.startEdit("b");
  await store.clearCompleted();
  assert.equal(store.getState().editingId, "b");
});

test("clearCompleted: un fallo deja todas las tareas", async () => {
  const { api, store } = await setup([task({ id: "a", completed: true })]);
  api.failNext("clearCompleted", networkError());
  assert.equal(await store.clearCompleted(), false);
  assert.deepEqual(ids(store), ["a"]);
});

// --- Edición -------------------------------------------------------------------------------------------------

test("startEdit abre el editor; con un id inexistente no hace nada; cancelEdit lo cierra", async () => {
  const { store } = await setup([task({ id: "a" })]);
  store.startEdit("nope");
  assert.equal(store.getState().editingId, null);
  store.startEdit("a");
  assert.equal(store.getState().editingId, "a");
  store.cancelEdit();
  assert.equal(store.getState().editingId, null);
  const seen = [];
  store.subscribe((s) => seen.push(s));
  store.cancelEdit();
  assert.equal(seen.length, 0, "cancelar sin editor no notifica");
});

test("saveEdit: valida sin llamar a la red; un título o prioridad inválidos lanzan ValidationError y el editor sigue abierto", async () => {
  const { api, store } = await setup([task({ id: "a" })]);
  store.startEdit("a");
  assert.throws(() => store.saveEdit("a", { title: "  " }), ValidationError);
  assert.throws(() => store.saveEdit("a", { priority: "extrema" }), /prioridad no es válida/);
  assert.equal(api.calls.length, 0);
  assert.equal(store.getState().editingId, "a");
});

test("saveEdit: envía solo los campos recibidos, normalizados, y cierra el editor", async () => {
  const { api, store } = await setup([task({ id: "a", title: "Vieja", priority: "low" })]);
  store.startEdit("a");
  assert.equal(await store.saveEdit("a", { title: "  Nueva   tarea ", priority: "high" }), true);
  assert.deepEqual(api.calls, [["updateTask", "a", { title: "Nueva tarea", priority: "high" }]]);
  assert.equal(store.getState().tasks[0].title, "Nueva tarea");
  assert.equal(store.getState().editingId, null);
  await store.saveEdit("a", { priority: "low" });
  assert.deepEqual(api.calls[1], ["updateTask", "a", { priority: "low" }]);
});

test("saveEdit: si el servidor falla, el editor SIGUE abierto para no perder lo escrito", async () => {
  const { api, store } = await setup([task({ id: "a" })]);
  store.startEdit("a");
  api.failNext("updateTask", serverError());
  assert.equal(await store.saveEdit("a", { title: "Otro" }), false);
  assert.equal(store.getState().editingId, "a");
  assert.equal(store.getState().tasks[0].title, "A");
});

// --- Concurrencia y estados de red ---------------------------------------------------------------------------

test("busy es true mientras hay una escritura en curso y vuelve a false al terminar", async () => {
  const { api, store } = await setup([task({ id: "a" })]);
  const seen = [];
  store.subscribe((s) => seen.push(s.busy));
  api.holdNext();
  const op = store.toggleTask("a");
  assert.equal(store.getState().busy, true);
  api.release();
  await op;
  assert.equal(store.getState().busy, false);
  assert.ok(seen.includes(true) && seen.at(-1) === false);
});

test("las operaciones se ejecutan EN SERIE: la segunda no sale hasta que termina la primera", async () => {
  const { api, store } = await setup([task({ id: "a" }), task({ id: "b" })]);
  api.holdNext();
  const first = store.toggleTask("a");
  const second = store.toggleTask("b");
  await tick();
  assert.deepEqual(api.calls.map((c) => c[1]), ["a"], "solo ha salido la primera");
  api.release();
  await first;
  await second;
  assert.deepEqual(api.calls.map((c) => c[1]), ["a", "b"]);
  assert.equal(store.getState().busy, false);
});

test("un fallo en una operación no bloquea las siguientes", async () => {
  const { api, store } = await setup([task({ id: "a" }), task({ id: "b" })]);
  api.failNext("updateTask", serverError());
  const first = store.toggleTask("a");
  const second = store.toggleTask("b");
  assert.equal(await first, false);
  assert.equal(await second, true);
  assert.equal(store.getState().tasks[1].completed, true);
});

test("busy sigue siendo true si quedan operaciones, y solo pasa a false cuando terminan todas", async () => {
  const { api, store } = await setup([task({ id: "a" }), task({ id: "b" })]);
  api.holdNext();
  const first = store.toggleTask("a");
  const second = store.toggleTask("b");
  await tick();
  api.holdNext(); // la siguiente petición (la de la segunda operación) también espera
  api.release();
  await first;
  await tick();
  assert.equal(store.getState().busy, true, "la segunda aún está en curso");
  api.release();
  await second;
  assert.equal(store.getState().busy, false);
});

test("idle() resuelve cuando no queda nada en curso", async () => {
  const { api, store } = await setup([task({ id: "a" })]);
  api.holdNext();
  const op = store.toggleTask("a");
  let finished = false;
  const waiting = store.idle().then(() => (finished = true));
  await tick();
  assert.equal(finished, false);
  api.release();
  await waiting;
  assert.equal(finished, true);
  await op;
  await store.idle(); // sin nada pendiente resuelve enseguida
});

test("dismissError cierra el aviso; sin error no notifica", async () => {
  const { api, store } = await setup([task({ id: "a" })]);
  api.failNext("updateTask", serverError());
  await store.toggleTask("a");
  assert.notEqual(store.getState().error, null);
  store.dismissError();
  assert.equal(store.getState().error, null);
  const seen = [];
  store.subscribe((s) => seen.push(s));
  store.dismissError();
  assert.equal(seen.length, 0);
});

test("un error de red durante una escritura mientras se edita no pierde el estado de los filtros", async () => {
  const { api, store } = await setup([task({ id: "a" })]);
  store.setStatus("pending");
  store.setQuery("zzz");
  api.failNext("updateTask", networkError());
  await store.toggleTask("a");
  assert.deepEqual(store.getState().criteria, { status: "pending", priority: "all", query: "zzz", label: "all" });
});

// --- Suscripciones y filtros ---------------------------------------------------------------------------------

test("subscribe no llama al suscriptor al registrarse, notifica los cambios y se puede cancelar", async () => {
  const { store } = await setup();
  const seen = [];
  const unsubscribe = store.subscribe((s) => seen.push(s.criteria.query));
  assert.equal(seen.length, 0);
  store.setQuery("a");
  assert.deepEqual(seen, ["a"]);
  unsubscribe();
  store.setQuery("b");
  assert.deepEqual(seen, ["a"]);
});

test("un suscriptor que lanza una excepción no rompe el almacén: los demás se enteran y busy no se queda atascado", async (t) => {
  const { store } = await setup([task({ id: "a" }), task({ id: "b" })]);
  const errors = [];
  t.mock.method(console, "error", (...args) => errors.push(args));
  const seen = [];
  store.subscribe(() => {
    throw new Error("suscriptor roto");
  });
  store.subscribe((state) => seen.push(state.busy));
  assert.equal(await store.toggleTask("a"), true, "la operación sale bien aunque un suscriptor falle");
  assert.equal(store.getState().busy, false, "el contador de operaciones en curso no se queda atascado");
  assert.equal(store.getState().tasks[0].completed, true);
  assert.ok(seen.includes(true) && seen.at(-1) === false, "el suscriptor sano recibió todos los cambios");
  assert.ok(errors.length > 0 && String(errors[0][1]).includes("suscriptor roto"), "el fallo se informa en la consola");
  assert.equal(await store.toggleTask("b"), true, "las operaciones siguientes funcionan");
});

test("el estado se trata como inmutable: cada cambio crea un objeto nuevo", async () => {
  const { store } = await setup();
  const before = store.getState();
  store.setQuery("x");
  assert.notEqual(store.getState(), before);
  assert.equal(before.criteria.query, "");
});

test("setStatus ignora valores inválidos", async () => {
  const { store } = await setup();
  store.setStatus("pending");
  assert.equal(store.getState().criteria.status, "pending");
  store.setStatus("inventado");
  store.setStatus(undefined);
  assert.equal(store.getState().criteria.status, "pending");
});

test("setPriorityFilter acepta all y las prioridades, e ignora el resto", async () => {
  const { store } = await setup();
  store.setPriorityFilter("high");
  assert.equal(store.getState().criteria.priority, "high");
  store.setPriorityFilter("all");
  assert.equal(store.getState().criteria.priority, "all");
  store.setPriorityFilter("extrema");
  assert.equal(store.getState().criteria.priority, "all");
});

test("setQuery se limita a la longitud máxima y descarta lo que no es texto", async () => {
  const { store } = await setup();
  store.setQuery("a".repeat(MAX_TITLE_LENGTH + 50));
  assert.equal(store.getState().criteria.query.length, MAX_TITLE_LENGTH);
  store.setQuery("hola");
  store.setQuery(42);
  store.setQuery(null);
  assert.equal(store.getState().criteria.query, "hola");
});

test("cambiar cualquier filtro cancela la edición abierta", async () => {
  const { store } = await setup([task({ id: "a" })]);
  for (const change of [() => store.setStatus("pending"), () => store.setPriorityFilter("low"), () => store.setQuery("x"), () => store.clearFilters()]) {
    store.startEdit("a");
    change();
    assert.equal(store.getState().editingId, null);
  }
});

test("clearFilters restablece todos los criterios", async () => {
  const { store } = await setup();
  store.setStatus("completed");
  store.setPriorityFilter("high");
  store.setQuery("x");
  store.clearFilters();
  assert.deepEqual(store.getState().criteria, { status: "all", priority: "all", query: "", label: "all" });
});

test("los filtros no se envían al servidor ni lo consultan (son estado de la vista)", async () => {
  const { api, store } = await setup([task({ id: "a" })]);
  store.setStatus("completed");
  store.setQuery("a");
  store.clearFilters();
  assert.equal(api.calls.length, 0);
});
