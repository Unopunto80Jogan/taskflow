// Capa de servicios: lógica pura, sin Express. Se prueba sin red y con ids y reloj controlados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONFLICT, INVALID_DATES, NOT_FOUND, createTaskService, taskService } from "../../server/src/services/task.service.js";
import { createMemoryTaskRepository } from "../../server/src/repositories/memory.repository.js";

/** Servicio con ids secuenciales y reloj controlable (avanza 1 ms por llamada y se puede fijar). */
function setup() {
  let n = 0;
  const clock = { value: 1000 };
  const service = createTaskService({ generateId: () => `id${++n}`, now: () => clock.value++ });
  return Object.assign(service, { clock });
}

const titles = async (service) => (await service.obtenerTodas()).map((t) => t.title);

test("obtenerTodas devuelve una lista vacía al empezar", async () => {
  assert.deepEqual(await setup().obtenerTodas(), []);
});

test("crearTarea construye la tarea completa con los valores por defecto", async () => {
  const service = setup();
  const task = await service.crearTarea({ title: "Estudiar", priority: "high" });
  assert.deepEqual(task, {
    id: "id1",
    title: "Estudiar",
    description: "",
    completed: false,
    status: "todo",
    priority: "high",
    createdAt: 1000,
    startDate: null,
    dueDate: null,
    completedAt: null,
    labels: [],
    checklist: [],
    assignee: null,
    timeSpentMs: 0,
    timerStartedAt: null,
    recurrence: null,
  });
});

test("crearTarea acepta los campos de Planner y da id a las subtareas", async () => {
  const service = setup();
  const task = await service.crearTarea({
    title: "Informe",
    priority: "medium",
    description: "Notas",
    status: "in_progress",
    startDate: "2026-12-01",
    dueDate: "2026-12-10",
    labels: ["trabajo"],
    checklist: [{ text: "Borrador", done: true }, { id: "mio", text: "Revisar", done: false }],
    assignee: "Ana",
    recurrence: "weekly",
  });
  assert.equal(task.status, "in_progress");
  assert.equal(task.completed, false);
  assert.deepEqual(task.checklist, [{ id: "id2", text: "Borrador", done: true }, { id: "mio", text: "Revisar", done: false }]);
  assert.equal(task.assignee, "Ana");
  assert.equal(task.recurrence, "weekly");
});

test("crear una tarea ya hecha fija completedAt", async () => {
  const service = setup();
  const task = await service.crearTarea({ title: "Hecha", priority: "low", status: "done" });
  assert.equal(task.completed, true);
  assert.equal(task.completedAt, task.createdAt);
});

test("la fecha límite anterior al inicio se rechaza", async () => {
  const service = setup();
  await assert.rejects(service.crearTarea({ title: "X", priority: "low", startDate: "2026-12-10", dueDate: "2026-12-01" }), { message: INVALID_DATES });
  assert.deepEqual(await service.obtenerTodas(), [], "no se guarda nada");
  await service.crearTarea({ title: "Y", priority: "low", startDate: "2026-12-10", dueDate: "2026-12-10" });
  assert.equal((await service.obtenerTodas()).length, 1, "el mismo día es válido");
});

test("la tarea más reciente aparece primero", async () => {
  const service = setup();
  for (const title of ["A", "B", "C"]) await service.crearTarea({ title, priority: "low" });
  assert.deepEqual(await titles(service), ["C", "B", "A"]);
});

test("los datos devueltos son COPIAS: modificarlas no altera el almacén", async () => {
  const service = setup();
  const created = await service.crearTarea({ title: "Original", priority: "low", labels: ["a"], checklist: [{ text: "s", done: false }] });
  created.title = "Manipulada";
  created.labels.push("zzz");
  created.checklist[0].done = true;
  const stored = await service.obtenerPorId("id1");
  assert.equal(stored.title, "Original");
  assert.deepEqual(stored.labels, ["a"]);
  assert.equal(stored.checklist[0].done, false);

  const listed = await service.obtenerTodas();
  listed[0].completed = true;
  listed.pop();
  assert.equal((await service.obtenerTodas()).length, 1);
  assert.equal((await service.obtenerTodas())[0].completed, false);
});

test("obtenerPorId devuelve la tarea o lanza NOT_FOUND", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  assert.equal((await service.obtenerPorId("id1")).title, "A");
  await assert.rejects(service.obtenerPorId("nope"), { message: NOT_FOUND });
});

test("los códigos de error son los mensajes exactos que espera el middleware de errores", () => {
  assert.equal(NOT_FOUND, "NOT_FOUND");
  assert.equal(CONFLICT, "CONFLICT");
  assert.equal(INVALID_DATES, "INVALID_DATES");
});

test("reemplazarTarea sustituye los campos editables y conserva id y createdAt", async () => {
  const service = setup();
  await service.crearTarea({ title: "Vieja", priority: "low", labels: ["x"], assignee: "Ana", dueDate: "2026-12-31" });
  const result = await service.reemplazarTarea("id1", { title: "Nueva", priority: "high", completed: true });
  assert.equal(result.id, "id1");
  assert.equal(result.createdAt, 1000);
  assert.equal(result.title, "Nueva");
  assert.equal(result.completed, true);
  assert.equal(result.status, "done");
  assert.deepEqual([result.labels, result.assignee, result.dueDate], [[], null, null], "los opcionales omitidos vuelven al valor por defecto");
  assert.deepEqual(await service.obtenerPorId("id1"), result);
});

test("reemplazarTarea no toca el tiempo registrado ni el cronómetro", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  await service.iniciarCronometro("id1");
  const result = await service.reemplazarTarea("id1", { title: "B", priority: "low", status: "in_progress" });
  assert.equal(result.timerStartedAt !== null, true);
});

test("reemplazarTarea es idempotente: repetirla deja el mismo estado", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  const data = { title: "B", priority: "medium", completed: false };
  const first = await service.reemplazarTarea("id1", data);
  const second = await service.reemplazarTarea("id1", data);
  assert.deepEqual(second, first);
  assert.equal((await service.obtenerTodas()).length, 1);
});

test("reemplazarTarea sobre un id inexistente lanza NOT_FOUND y no crea nada", async () => {
  const service = setup();
  await assert.rejects(service.reemplazarTarea("x", { title: "A", priority: "low", completed: false }), { message: NOT_FOUND });
  assert.equal((await service.obtenerTodas()).length, 0);
});

test("actualizarTarea (PATCH) cambia solo lo recibido", async () => {
  const service = setup();
  await service.crearTarea({ title: "Título", priority: "low" });
  const done = await service.actualizarTarea("id1", { completed: true });
  assert.deepEqual([done.title, done.completed, done.status, done.priority], ["Título", true, "done", "low"]);
  assert.equal((await service.actualizarTarea("id1", { title: "Otro" })).completed, true, "el estado previo se conserva");
  assert.equal((await service.actualizarTarea("id1", { priority: "high" })).title, "Otro");
});

test("completed y status se mantienen coherentes en los dos sentidos", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  assert.equal((await service.actualizarTarea("id1", { status: "done" })).completed, true);
  assert.equal((await service.actualizarTarea("id1", { completed: false })).status, "todo", "reabrir vuelve a por hacer");
  await service.actualizarTarea("id1", { status: "in_progress" });
  assert.equal((await service.actualizarTarea("id1", { completed: false })).status, "in_progress", "quitar completed no degrada un estado en curso");
  assert.equal((await service.actualizarTarea("id1", { completed: true })).status, "done");
});

test("completedAt se fija al completar y se borra al reabrir", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  service.clock.value = 5000;
  const done = await service.actualizarTarea("id1", { completed: true });
  assert.equal(done.completedAt, 5000);
  assert.equal((await service.actualizarTarea("id1", { title: "B" })).completedAt, 5000, "editar otra cosa no lo mueve");
  assert.equal((await service.actualizarTarea("id1", { completed: false })).completedAt, null);
});

test("un PATCH que deja la fecha límite antes del inicio guardado se rechaza", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low", startDate: "2026-12-10" });
  await assert.rejects(service.actualizarTarea("id1", { dueDate: "2026-12-01" }), { message: INVALID_DATES });
  assert.equal((await service.obtenerPorId("id1")).dueDate, null, "no se guardó");
});

test("actualizarTarea sobre un id inexistente lanza NOT_FOUND", async () => {
  await assert.rejects(setup().actualizarTarea("x", { completed: true }), { message: NOT_FOUND });
});

test("actualizar una tarea no toca a las demás ni cambia el orden", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  await service.crearTarea({ title: "B", priority: "low" });
  await service.actualizarTarea("id1", { completed: true });
  assert.deepEqual((await service.obtenerTodas()).map((t) => [t.title, t.completed]), [["B", false], ["A", true]]);
});

test("eliminarTarea quita solo esa tarea", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  await service.crearTarea({ title: "B", priority: "low" });
  assert.equal(await service.eliminarTarea("id1"), undefined);
  assert.deepEqual(await titles(service), ["B"]);
});

test("eliminar un id inexistente lanza NOT_FOUND (también una segunda vez)", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  await service.eliminarTarea("id1");
  await assert.rejects(service.eliminarTarea("id1"), { message: NOT_FOUND });
  await assert.rejects(service.eliminarTarea("999"), { message: NOT_FOUND });
});

test("eliminarCompletadas devuelve cuántas quitó y deja las pendientes", async () => {
  const service = setup();
  for (const title of ["A", "B", "C"]) await service.crearTarea({ title, priority: "low" });
  await service.actualizarTarea("id1", { completed: true });
  await service.actualizarTarea("id3", { completed: true });
  assert.equal(await service.eliminarCompletadas(), 2);
  assert.deepEqual(await titles(service), ["B"]);
  assert.equal(await service.eliminarCompletadas(), 0, "sin completadas no quita nada");
});

// ---------------------------------------------------------------- cronómetro

test("el cronómetro suma el tiempo transcurrido y pasa la tarea a «en curso»", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  service.clock.value = 10_000;
  const started = await service.iniciarCronometro("id1");
  assert.equal(started.timerStartedAt, 10_000);
  assert.equal(started.status, "in_progress");
  service.clock.value = 70_000;
  const stopped = await service.detenerCronometro("id1");
  assert.equal(stopped.timeSpentMs, 60_000, "60 s exactos entre iniciar y parar");
  assert.equal(stopped.timerStartedAt, null);
  assert.equal(stopped.status, "in_progress");
});

test("el tiempo se acumula entre varias sesiones del cronómetro", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  service.clock.value = 0;
  await service.iniciarCronometro("id1"); // t=0
  service.clock.value = 1000;
  await service.detenerCronometro("id1"); // +1000
  service.clock.value = 5000;
  await service.iniciarCronometro("id1");
  service.clock.value = 5500;
  assert.equal((await service.detenerCronometro("id1")).timeSpentMs, 1500);
});

test("no se arranca un cronómetro ya en marcha ni en una tarea completada, ni se para uno parado (409)", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  await assert.rejects(service.detenerCronometro("id1"), { message: CONFLICT });
  await service.iniciarCronometro("id1");
  await assert.rejects(service.iniciarCronometro("id1"), { message: CONFLICT });
  await service.detenerCronometro("id1");
  await service.actualizarTarea("id1", { completed: true });
  await assert.rejects(service.iniciarCronometro("id1"), { message: CONFLICT });
  await assert.rejects(service.iniciarCronometro("nope"), { message: NOT_FOUND });
  await assert.rejects(service.detenerCronometro("nope"), { message: NOT_FOUND });
});

test("completar una tarea con el cronómetro en marcha lo detiene y guarda el tiempo", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  service.clock.value = 0;
  await service.iniciarCronometro("id1");
  service.clock.value = 2000;
  const done = await service.actualizarTarea("id1", { completed: true });
  assert.equal(done.timerStartedAt, null);
  assert.equal(done.timeSpentMs, 2000);
});

test("un reloj que va hacia atrás nunca resta tiempo", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  service.clock.value = 5000;
  await service.iniciarCronometro("id1");
  service.clock.value = 1000;
  assert.equal((await service.detenerCronometro("id1")).timeSpentMs, 0);
});

// ---------------------------------------------------------------- repetición

test("completar una tarea repetitiva crea la siguiente con las fechas desplazadas y sin progreso", async () => {
  const service = setup();
  await service.crearTarea({
    title: "Informe semanal",
    priority: "high",
    startDate: "2026-12-01",
    dueDate: "2026-12-05",
    recurrence: "weekly",
    labels: ["trabajo"],
    checklist: [{ text: "Datos", done: true }],
  });
  await service.iniciarCronometro("id1");
  await service.actualizarTarea("id1", { completed: true });
  const all = await service.obtenerTodas();
  assert.equal(all.length, 2);
  const next = all[0];
  assert.deepEqual(
    [next.title, next.status, next.completed, next.startDate, next.dueDate, next.recurrence, next.completedAt, next.timeSpentMs, next.timerStartedAt],
    ["Informe semanal", "todo", false, "2026-12-08", "2026-12-12", "weekly", null, 0, null],
  );
  assert.deepEqual(next.labels, ["trabajo"]);
  assert.equal(next.checklist[0].text, "Datos");
  assert.equal(next.checklist[0].done, false, "las subtareas de la siguiente empiezan sin marcar");
  assert.notEqual(next.checklist[0].id, all[1].checklist[0].id);
  assert.notEqual(next.id, all[1].id);
});

test("reabrir y volver a completar una tarea repetitiva crea otra ocurrencia; editarla ya completa no", async () => {
  const service = setup();
  await service.crearTarea({ title: "R", priority: "low", dueDate: "2026-12-01", recurrence: "daily" });
  await service.actualizarTarea("id1", { completed: true });
  await service.actualizarTarea("id1", { title: "R2" });
  assert.equal((await service.obtenerTodas()).length, 2, "editar no genera más");
  await service.actualizarTarea("id1", { completed: false });
  await service.actualizarTarea("id1", { completed: true });
  assert.equal((await service.obtenerTodas()).length, 3);
});

test("una tarea sin repetición no genera siguiente", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  await service.actualizarTarea("id1", { completed: true });
  assert.equal((await service.obtenerTodas()).length, 1);
});

test("la repetición mensual respeta el último día del mes", async () => {
  const service = setup();
  await service.crearTarea({ title: "Fin de mes", priority: "low", dueDate: "2026-01-31", recurrence: "monthly" });
  await service.actualizarTarea("id1", { completed: true });
  assert.equal((await service.obtenerTodas())[0].dueDate, "2026-02-28");
});

// ---------------------------------------------------------------- importación y repositorio

test("añadirImportadas inserta con ids nuevos, conserva el orden recibido y no pisa las existentes", async () => {
  const service = setup();
  await service.crearTarea({ title: "Existente", priority: "low" });
  const imported = [
    { ...(await service.obtenerPorId("id1")), id: "de-fuera-1", title: "Primera" },
    { ...(await service.obtenerPorId("id1")), id: "id1", title: "Segunda (id colisionante)" },
  ];
  assert.equal(await service.añadirImportadas(imported), 2);
  assert.deepEqual(await titles(service), ["Primera", "Segunda (id colisionante)", "Existente"]);
  const ids = (await service.obtenerTodas()).map((t) => t.id);
  assert.equal(new Set(ids).size, 3, "ningún id repetido");
  assert.ok(!ids.includes("de-fuera-1"));
});

test("reemplazarTodas sustituye el contenido", async () => {
  const service = setup();
  await service.crearTarea({ title: "A", priority: "low" });
  const [task] = await service.obtenerTodas();
  await service.reemplazarTodas([{ ...task, id: "z", title: "Nueva" }]);
  assert.deepEqual(await titles(service), ["Nueva"]);
});

test("cada servicio tiene su propio almacén (instancias independientes)", async () => {
  const a = setup();
  const b = setup();
  await a.crearTarea({ title: "Solo en A", priority: "low" });
  assert.equal((await b.obtenerTodas()).length, 0);
});

test("el servicio usa el repositorio que se le inyecta", async () => {
  const repository = createMemoryTaskRepository();
  const service = createTaskService({ repository });
  await service.crearTarea({ title: "Visible en el repositorio", priority: "low" });
  assert.equal((await repository.findAll())[0].title, "Visible en el repositorio");
});

test("por defecto genera UUID reales y usa el reloj del sistema", async () => {
  const service = createTaskService();
  const before = Date.now();
  const task = await service.crearTarea({ title: "Real", priority: "medium" });
  assert.match(task.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.ok(task.createdAt >= before && task.createdAt <= Date.now());
  assert.notEqual((await service.crearTarea({ title: "Otra", priority: "medium" })).id, task.id);
});

test("existe una instancia compartida para la aplicación", () => {
  assert.equal(typeof taskService.crearTarea, "function");
});

// ---------------------------------------------------------------- importarTareas

test("importarTareas (merge) construye tareas completas con ids nuevos y conserva el histórico", async () => {
  const service = setup();
  await service.crearTarea({ title: "Existente", priority: "low" });
  const count = await service.importarTareas(
    [
      { title: "Hecha", priority: "high", status: "done", createdAt: 100, completedAt: 500, timeSpentMs: 4000, labels: ["x"], checklist: [{ text: "p", done: true }] },
      { title: "Pendiente" },
    ],
    "merge",
  );
  assert.equal(count, 2);
  const all = await service.obtenerTodas();
  assert.deepEqual(all.map((t) => t.title), ["Hecha", "Pendiente", "Existente"]);
  const [hecha, pendiente] = all;
  assert.equal(hecha.completed, true);
  assert.equal(hecha.createdAt, 100);
  assert.equal(hecha.completedAt, 500);
  assert.equal(hecha.timeSpentMs, 4000);
  assert.equal(hecha.timerStartedAt, null);
  assert.equal(hecha.checklist[0].id.startsWith("id"), true);
  assert.equal(pendiente.priority, "medium");
  assert.equal(pendiente.completedAt, null);
  assert.equal(pendiente.status, "todo");
  assert.equal(new Set(all.map((t) => t.id)).size, 3);
});

test("importarTareas (replace) sustituye todo y mantiene el orden recibido", async () => {
  const service = setup();
  await service.crearTarea({ title: "Se pierde", priority: "low" });
  await service.importarTareas([{ title: "Uno" }, { title: "Dos" }], "replace");
  assert.deepEqual(await titles(service), ["Uno", "Dos"]);
});

test("importarTareas: una tarea completada sin fecha de finalización usa el instante actual y nunca anterior a la creación", async () => {
  const service = setup();
  service.clock.value = 9000;
  await service.importarTareas([{ title: "A", status: "done" }, { title: "B", status: "done", createdAt: 20000 }], "merge");
  const [a, b] = await service.obtenerTodas();
  assert.equal(a.completedAt, 9000);
  assert.equal(b.completedAt, 20000);
});

test("importarTareas es todo o nada si las fechas son incoherentes", async () => {
  const service = setup();
  await assert.rejects(service.importarTareas([{ title: "ok" }, { title: "mal", startDate: "2026-12-10", dueDate: "2026-12-01" }], "merge"), { message: INVALID_DATES });
  assert.deepEqual(await service.obtenerTodas(), []);
});

test("importarTareas nunca reutiliza el id ni el cronómetro de los datos recibidos", async () => {
  const service = setup();
  await service.importarTareas([{ title: "A", id: "ajeno", timerStartedAt: 5, timeSpentMs: 10 }], "merge");
  const [task] = await service.obtenerTodas();
  assert.notEqual(task.id, "ajeno");
  assert.equal(task.timerStartedAt, null);
  assert.equal(task.timeSpentMs, 10);
});
