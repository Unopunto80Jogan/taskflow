// Capa de servicios: lógica pura, sin Express. Se prueba sin red y con ids y reloj controlados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { NOT_FOUND, createTaskService, taskService } from "../../server/src/services/task.service.js";

/** Servicio con ids secuenciales y reloj que avanza 1 ms por llamada. */
function setup() {
  let n = 0;
  let clock = 1000;
  return createTaskService({ generateId: () => `id${++n}`, now: () => clock++ });
}

test("obtenerTodas devuelve una lista vacía al empezar", () => {
  assert.deepEqual(setup().obtenerTodas(), []);
});

test("crearTarea construye la tarea completa: id, completed=false y createdAt del reloj", () => {
  const service = setup();
  const task = service.crearTarea({ title: "Estudiar", priority: "high" });
  assert.deepEqual(task, { id: "id1", title: "Estudiar", completed: false, priority: "high", createdAt: 1000 });
});

test("la tarea más reciente aparece primero", () => {
  const service = setup();
  service.crearTarea({ title: "A", priority: "low" });
  service.crearTarea({ title: "B", priority: "low" });
  service.crearTarea({ title: "C", priority: "low" });
  assert.deepEqual(service.obtenerTodas().map((t) => t.title), ["C", "B", "A"]);
});

test("los datos devueltos son COPIAS: modificarlas no altera el almacén", () => {
  const service = setup();
  const created = service.crearTarea({ title: "Original", priority: "low" });
  created.title = "Manipulada";
  assert.equal(service.obtenerPorId("id1").title, "Original");

  const listed = service.obtenerTodas();
  listed[0].completed = true;
  listed.pop();
  assert.equal(service.obtenerTodas().length, 1);
  assert.equal(service.obtenerTodas()[0].completed, false);

  const one = service.obtenerPorId("id1");
  one.priority = "high";
  assert.equal(service.obtenerPorId("id1").priority, "low");
});

test("obtenerPorId devuelve la tarea o lanza NOT_FOUND", () => {
  const service = setup();
  service.crearTarea({ title: "A", priority: "low" });
  assert.equal(service.obtenerPorId("id1").title, "A");
  assert.throws(() => service.obtenerPorId("nope"), { message: NOT_FOUND });
});

test("NOT_FOUND es el mensaje exacto que espera el middleware de errores", () => {
  assert.equal(NOT_FOUND, "NOT_FOUND");
});

test("reemplazarTarea sustituye los campos editables y conserva id y createdAt", () => {
  const service = setup();
  service.crearTarea({ title: "Vieja", priority: "low" });
  const result = service.reemplazarTarea("id1", { title: "Nueva", priority: "high", completed: true });
  assert.deepEqual(result, { id: "id1", title: "Nueva", completed: true, priority: "high", createdAt: 1000 });
  assert.deepEqual(service.obtenerPorId("id1"), result);
});

test("reemplazarTarea es idempotente: repetirla deja el mismo estado", () => {
  const service = setup();
  service.crearTarea({ title: "A", priority: "low" });
  const data = { title: "B", priority: "medium", completed: false };
  const first = service.reemplazarTarea("id1", data);
  const second = service.reemplazarTarea("id1", data);
  assert.deepEqual(second, first);
  assert.equal(service.obtenerTodas().length, 1);
});

test("reemplazarTarea sobre un id inexistente lanza NOT_FOUND y no crea nada", () => {
  const service = setup();
  assert.throws(() => service.reemplazarTarea("x", { title: "A", priority: "low", completed: false }), { message: NOT_FOUND });
  assert.equal(service.obtenerTodas().length, 0);
});

test("actualizarTarea (PATCH) cambia solo lo recibido", () => {
  const service = setup();
  service.crearTarea({ title: "Título", priority: "low" });
  assert.deepEqual(service.actualizarTarea("id1", { completed: true }), { id: "id1", title: "Título", completed: true, priority: "low", createdAt: 1000 });
  assert.equal(service.actualizarTarea("id1", { title: "Otro" }).completed, true, "el estado previo se conserva");
  assert.equal(service.actualizarTarea("id1", { priority: "high" }).title, "Otro");
});

test("actualizarTarea sobre un id inexistente lanza NOT_FOUND", () => {
  assert.throws(() => setup().actualizarTarea("x", { completed: true }), { message: NOT_FOUND });
});

test("actualizar una tarea no toca a las demás ni cambia el orden", () => {
  const service = setup();
  service.crearTarea({ title: "A", priority: "low" });
  service.crearTarea({ title: "B", priority: "low" });
  service.actualizarTarea("id1", { completed: true });
  assert.deepEqual(service.obtenerTodas().map((t) => [t.title, t.completed]), [["B", false], ["A", true]]);
});

test("eliminarTarea quita solo esa tarea", () => {
  const service = setup();
  service.crearTarea({ title: "A", priority: "low" });
  service.crearTarea({ title: "B", priority: "low" });
  assert.equal(service.eliminarTarea("id1"), undefined);
  assert.deepEqual(service.obtenerTodas().map((t) => t.title), ["B"]);
});

test("eliminar un id inexistente lanza NOT_FOUND (también una segunda vez)", () => {
  const service = setup();
  service.crearTarea({ title: "A", priority: "low" });
  service.eliminarTarea("id1");
  assert.throws(() => service.eliminarTarea("id1"), { message: NOT_FOUND });
  assert.throws(() => service.eliminarTarea("999"), { message: NOT_FOUND });
});

test("eliminarCompletadas devuelve cuántas quitó y deja las pendientes", () => {
  const service = setup();
  service.crearTarea({ title: "A", priority: "low" });
  service.crearTarea({ title: "B", priority: "low" });
  service.crearTarea({ title: "C", priority: "low" });
  service.actualizarTarea("id1", { completed: true });
  service.actualizarTarea("id3", { completed: true });
  assert.equal(service.eliminarCompletadas(), 2);
  assert.deepEqual(service.obtenerTodas().map((t) => t.title), ["B"]);
  assert.equal(service.eliminarCompletadas(), 0, "sin completadas no quita nada");
});

test("cada servicio tiene su propio almacén (instancias independientes)", () => {
  const a = setup();
  const b = setup();
  a.crearTarea({ title: "Solo en A", priority: "low" });
  assert.equal(b.obtenerTodas().length, 0);
});

test("por defecto genera UUID reales y usa el reloj del sistema", () => {
  const service = createTaskService();
  const before = Date.now();
  const task = service.crearTarea({ title: "Real", priority: "medium" });
  assert.match(task.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.ok(task.createdAt >= before && task.createdAt <= Date.now());
  assert.notEqual(service.crearTarea({ title: "Otra", priority: "medium" }).id, task.id);
});

test("existe una instancia compartida para la aplicación", () => {
  assert.equal(typeof taskService.crearTarea, "function");
});
