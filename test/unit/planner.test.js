// Campos tipo Planner en el cliente: validación, normalización, formato y operaciones del almacén.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../../public/js/api/client.js";
import {
  checklistProgress,
  collectLabels,
  dueState,
  elapsedMs,
  filterTasks,
  formatDate,
  formatDuration,
  hasActiveCriteria,
  matchesQuery,
  normalizeTask,
  sanitizeTasks,
} from "../../public/js/domain/tasks.js";
import { ValidationError, checklistToText, isIsoDate, parseChecklist, parseLabels, validateTaskFields } from "../../public/js/domain/validation.js";
import { createStore } from "../../public/js/state/store.js";

const base = (over = {}) => ({ id: "t1", title: "A", completed: false, priority: "medium", createdAt: 1, ...over });
const full = (over = {}) => normalizeTask(base(over));

// --------------------------------------------------------------------------------------------- validación

test("isIsoDate rechaza fechas inexistentes", () => {
  assert.equal(isIsoDate("2026-12-04"), true);
  for (const bad of ["2026-02-30", "2026-13-01", "26-01-01", "2026-1-1", "", null, 5]) assert.equal(isIsoDate(bad), false, String(bad));
});

test("parseLabels: separa por comas, recorta y quita vacías y repetidas", () => {
  assert.deepEqual(parseLabels(" web , Casa,WEB,, urgente "), ["web", "Casa", "urgente"]);
  assert.deepEqual(parseLabels(""), []);
});

test("parseChecklist y checklistToText son inversas; [x] marca hecha", () => {
  const items = parseChecklist("[x] uno\n  dos\n\n[ ] tres\r\n[X] cuatro");
  assert.deepEqual(items, [{ text: "uno", done: true }, { text: "dos", done: false }, { text: "tres", done: false }, { text: "cuatro", done: true }]);
  assert.deepEqual(parseChecklist(checklistToText(items)), items);
});

test("validateTaskFields: valores por defecto y conversión a formato de la API", () => {
  const result = validateTaskFields({});
  assert.deepEqual(result, { ok: true, value: { description: "", status: "todo", startDate: null, dueDate: null, labels: [], checklist: [], assignee: null, recurrence: null } });
  const filled = validateTaskFields({ description: " notas ", status: "in_progress", startDate: "2026-12-01", dueDate: "2026-12-10", labels: "a, b", assignee: "  Ana  ", recurrence: "weekly", checklist: "[x] p1\np2" });
  assert.equal(filled.ok, true);
  assert.deepEqual(filled.ok && filled.value, {
    description: "notas",
    status: "in_progress",
    startDate: "2026-12-01",
    dueDate: "2026-12-10",
    labels: ["a", "b"],
    checklist: [{ text: "p1", done: true }, { text: "p2", done: false }],
    assignee: "Ana",
    recurrence: "weekly",
  });
});

test("validateTaskFields rechaza cada campo inválido con un mensaje", () => {
  const bad = [
    { description: "x".repeat(2001) },
    { status: "otro" },
    { startDate: "2026-02-30" },
    { dueDate: "mañana" },
    { startDate: "2026-12-10", dueDate: "2026-12-01" },
    { labels: Array.from({ length: 11 }, (_, i) => `e${i}`).join(",") },
    { labels: "x".repeat(31) },
    { checklist: Array.from({ length: 31 }, (_, i) => `s${i}`).join("\n") },
    { checklist: "x".repeat(121) },
    { assignee: "x".repeat(61) },
    { recurrence: "yearly" },
  ];
  for (const fields of bad) {
    const result = validateTaskFields(fields);
    assert.equal(result.ok, false, JSON.stringify(fields).slice(0, 60));
    assert.ok(!result.ok && result.error.length > 5);
  }
});

// --------------------------------------------------------------------------------------------- dominio

test("normalizeTask completa los campos que faltan (respuesta antigua del servidor)", () => {
  assert.deepEqual(full({ completed: true }), {
    id: "t1",
    title: "A",
    completed: true,
    priority: "medium",
    createdAt: 1,
    description: "",
    status: "done",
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

test("normalizeTask descarta valores con forma inválida y mantiene completed ⇔ done", () => {
  const task = full({ status: "in_progress", completed: true, dueDate: "2026-02-30", labels: ["ok", 5, "", "x".repeat(31)], checklist: [{ id: "a", text: "t", done: true }, { id: 1 }, null], timeSpentMs: -5, timerStartedAt: "x", recurrence: "yearly", assignee: "" });
  assert.equal(task.status, "in_progress");
  assert.equal(task.completed, false, "el estado manda");
  assert.equal(task.dueDate, null);
  assert.deepEqual(task.labels, ["ok"]);
  assert.deepEqual(task.checklist, [{ id: "a", text: "t", done: true }]);
  assert.equal(task.timeSpentMs, 0);
  assert.equal(task.timerStartedAt, null);
  assert.equal(task.recurrence, null);
  assert.equal(task.assignee, null);
});

test("sanitizeTasks normaliza y no deja pasar propiedades desconocidas", () => {
  const [task] = sanitizeTasks([{ ...base(), hack: "<img onerror=x>", labels: ["a"] }]);
  assert.equal("hack" in task, false);
  assert.deepEqual(task.labels, ["a"]);
});

test("dueState: vencida, hoy, pronto (3 días), más adelante, sin fecha y completadas", () => {
  const today = "2026-12-04";
  assert.equal(dueState({ dueDate: "2026-12-03", completed: false }, today), "overdue");
  assert.equal(dueState({ dueDate: "2026-12-04", completed: false }, today), "today");
  assert.equal(dueState({ dueDate: "2026-12-07", completed: false }, today), "soon");
  assert.equal(dueState({ dueDate: "2026-12-08", completed: false }, today), "later");
  assert.equal(dueState({ dueDate: null, completed: false }, today), "none");
  assert.equal(dueState({ dueDate: "2026-01-01", completed: true }, today), "none", "una completada nunca está vencida");
});

test("elapsedMs suma el tramo en curso y nunca es negativo", () => {
  assert.equal(elapsedMs({ timeSpentMs: 5000, timerStartedAt: null }, 99_999), 5000);
  assert.equal(elapsedMs({ timeSpentMs: 5000, timerStartedAt: 1000 }, 4000), 8000);
  assert.equal(elapsedMs({ timeSpentMs: 0, timerStartedAt: 9000 }, 1000), 0, "reloj del servidor adelantado");
});

test("formatDuration", () => {
  assert.equal(formatDuration(0), "0 s");
  assert.equal(formatDuration(45_000), "45 s");
  assert.equal(formatDuration(60_000), "1 min 00 s");
  assert.equal(formatDuration(12 * 60_000 + 3000), "12 min 03 s");
  assert.equal(formatDuration(3600_000 + 5 * 60_000 + 59_000), "1 h 05 min");
  assert.equal(formatDuration(-5), "0 s");
});

test("formatDate y checklistProgress y collectLabels", () => {
  assert.equal(formatDate("2026-12-04"), "4 dic 2026");
  assert.equal(formatDate("2027-01-31"), "31 ene 2027");
  assert.deepEqual(checklistProgress({ checklist: [{ id: "a", text: "x", done: true }, { id: "b", text: "y", done: false }] }), { done: 1, total: 2 });
  assert.deepEqual(collectLabels([full({ labels: ["b", "a"] }), full({ id: "t2", labels: ["a", "ñu"] })]), ["a", "b", "ñu"]);
});

test("la búsqueda también mira notas, etiquetas y responsable", () => {
  const task = full({ title: "Informe", description: "revisar números", labels: ["Finanzas"], assignee: "Ángela" });
  assert.equal(matchesQuery(task, "numeros"), true);
  assert.equal(matchesQuery(task, "finanzas informe"), true);
  assert.equal(matchesQuery(task, "angela"), true);
  assert.equal(matchesQuery(task, "inexistente"), false);
});

test("filtro por etiqueta y hasActiveCriteria", () => {
  const tasks = [full({ labels: ["a"] }), full({ id: "t2", labels: ["b"] }), full({ id: "t3" })];
  assert.deepEqual(filterTasks(tasks, { label: "a" }).map((t) => t.id), ["t1"]);
  assert.equal(filterTasks(tasks, { label: "all" }).length, 3);
  assert.equal(hasActiveCriteria({ label: "a" }), true);
  assert.equal(hasActiveCriteria({ label: "all" }), false);
});

// --------------------------------------------------------------------------------------------- almacén

/** API mínima con las operaciones nuevas. */
function plannerApi(initial = []) {
  let tasks = initial.map((t) => ({ ...t }));
  const calls = [];
  const fail = new Map();
  const api = {
    calls,
    failNext: (name, error) => fail.set(name, error),
    async call(name, args, action) {
      calls.push([name, ...args]);
      if (fail.has(name)) {
        const error = fail.get(name);
        fail.delete(name);
        throw error;
      }
      return action();
    },
    listTasks() {
      return api.call("listTasks", [], () => tasks.map((t) => ({ ...t })));
    },
    createTask(body) {
      return api.call("createTask", [body], () => {
        const created = { id: "n1", completed: false, createdAt: 5, ...body };
        tasks = [created, ...tasks];
        return created;
      });
    },
    updateTask(id, body) {
      return api.call("updateTask", [id, body], () => {
        tasks = tasks.map((t) => (t.id === id ? { ...t, ...body, ...(body.status ? { completed: body.status === "done" } : {}) } : t));
        return tasks.find((t) => t.id === id);
      });
    },
    startTimer(id) {
      return api.call("startTimer", [id], () => {
        tasks = tasks.map((t) => (t.id === id ? { ...t, timerStartedAt: 1000, status: "in_progress" } : t));
        return tasks.find((t) => t.id === id);
      });
    },
    stopTimer(id) {
      return api.call("stopTimer", [id], () => {
        tasks = tasks.map((t) => (t.id === id ? { ...t, timerStartedAt: null, timeSpentMs: 4000 } : t));
        return tasks.find((t) => t.id === id);
      });
    },
    importTasks(payload) {
      return api.call("importTasks", [payload], () => {
        tasks = [{ id: "imp", title: "Importada", completed: false, priority: "low", createdAt: 9 }, ...tasks];
        return { imported: payload.mode === "merge" ? 1 : 2, mode: payload.mode };
      });
    },
  };
  return api;
}

test("addTask con campos: valida sin red y envía todos en el cuerpo", async () => {
  const api = plannerApi();
  const store = createStore({ api });
  assert.throws(() => store.addTask("A", "low", { dueDate: "2026-02-30" }), ValidationError);
  assert.equal(api.calls.length, 0, "un campo inválido no llega a la red");
  assert.equal(await store.addTask("  Informe ", "high", { labels: "a,b", dueDate: "2026-12-31", checklist: "[x] uno" }), true);
  const [, body] = api.calls.find((c) => c[0] === "createTask");
  assert.equal(body.title, "Informe");
  assert.deepEqual(body.labels, ["a", "b"]);
  assert.equal(body.dueDate, "2026-12-31");
  assert.deepEqual(body.checklist, [{ text: "uno", done: true }]);
  assert.equal(store.getState().tasks[0].labels.length, 2, "la tarea guardada se normaliza al llegar");
});

test("addTask sin campos conserva el cuerpo simple de siempre", async () => {
  const api = plannerApi();
  const store = createStore({ api });
  await store.addTask("A", "low");
  assert.deepEqual(api.calls.find((c) => c[0] === "createTask")[1], { title: "A", priority: "low" });
});

test("saveEdit con campos envía título, prioridad y el resto en un solo PATCH", async () => {
  const api = plannerApi([base()]);
  const store = createStore({ api });
  await store.load();
  store.startEdit("t1");
  assert.throws(() => store.saveEdit("t1", { title: "B", fields: { status: "raro" } }), ValidationError);
  assert.equal(store.getState().editingId, "t1", "el editor sigue abierto si falla la validación");
  assert.equal(await store.saveEdit("t1", { title: "B", priority: "high", fields: { assignee: "Ana", labels: "x" } }), true);
  const [, id, body] = api.calls.find((c) => c[0] === "updateTask");
  assert.equal(id, "t1");
  assert.equal(body.title, "B");
  assert.equal(body.assignee, "Ana");
  assert.deepEqual(body.labels, ["x"]);
  assert.equal(store.getState().editingId, null);
});

test("setTaskStatus ignora estados inválidos y tareas inexistentes", async () => {
  const api = plannerApi([base()]);
  const store = createStore({ api });
  await store.load();
  assert.equal(await store.setTaskStatus("t1", "raro"), false);
  assert.equal(await store.setTaskStatus("nope", "done"), false);
  assert.equal(api.calls.some((c) => c[0] === "updateTask"), false);
  assert.equal(await store.setTaskStatus("t1", "done"), true);
  assert.equal(store.getState().tasks[0].completed, true);
  assert.equal(store.getState().tasks[0].status, "done");
});

test("cronómetro: start y stop actualizan la tarea", async () => {
  const api = plannerApi([base()]);
  const store = createStore({ api });
  await store.load();
  await store.startTimer("t1");
  assert.equal(store.getState().tasks[0].timerStartedAt, 1000);
  assert.equal(store.getState().tasks[0].status, "in_progress");
  await store.stopTimer("t1");
  assert.equal(store.getState().tasks[0].timerStartedAt, null);
  assert.equal(store.getState().tasks[0].timeSpentMs, 4000);
});

test("un 409 del cronómetro muestra el aviso y resincroniza la lista", async () => {
  const api = plannerApi([base()]);
  const store = createStore({ api });
  await store.load();
  api.failNext("startTimer", new ApiError("La operación no es posible en el estado actual de la tarea.", { status: 409, code: "CONFLICT" }));
  assert.equal(await store.startTimer("t1"), false);
  assert.match(store.getState().error.message, /no es posible/);
  assert.equal(api.calls.filter((c) => c[0] === "listTasks").length, 2, "se recargó la lista");
});

test("toggleChecklistItem envía la lista completa con la subtarea invertida", async () => {
  const api = plannerApi([base({ checklist: [{ id: "a", text: "uno", done: false }, { id: "b", text: "dos", done: true }] })]);
  const store = createStore({ api });
  await store.load();
  assert.equal(await store.toggleChecklistItem("t1", "zzz"), false);
  assert.equal(await store.toggleChecklistItem("nope", "a"), false);
  assert.equal(await store.toggleChecklistItem("t1", "a"), true);
  const [, , body] = api.calls.find((c) => c[0] === "updateTask");
  assert.deepEqual(body.checklist, [{ id: "a", text: "uno", done: true }, { id: "b", text: "dos", done: true }]);
});

test("importTasks recarga la lista y deja un aviso con el recuento", async () => {
  const api = plannerApi([base()]);
  const store = createStore({ api });
  await store.load();
  assert.equal(await store.importTasks({ mode: "merge", format: "csv", data: "title\nx" }), true);
  assert.equal(store.getState().tasks.length, 2);
  assert.equal(store.getState().notice, "Se han importado 1 tarea.");
  await store.importTasks({ mode: "replace", format: "json", data: [] });
  assert.equal(store.getState().notice, "Se han importado 2 tareas.");
  store.dismissNotice();
  assert.equal(store.getState().notice, null);
});

test("importTasks fallido: error con el motivo del servidor, sin aviso y la lista intacta", async () => {
  const api = plannerApi([base()]);
  const store = createStore({ api });
  await store.load();
  api.failNext("importTasks", new ApiError("Los datos enviados no son válidos.", { status: 400, code: "VALIDATION_ERROR", details: [{ field: "tasks[1].title", message: "El título no puede estar vacío." }] }));
  assert.equal(await store.importTasks({ mode: "merge", format: "json", data: [] }), false);
  assert.match(store.getState().error.message, /Los datos enviados no son válidos\. El título no puede estar vacío\./);
  assert.equal(store.getState().notice, null);
  assert.equal(store.getState().tasks.length, 1);
});

test("el aviso de éxito se borra al hacer otra operación", async () => {
  const api = plannerApi([base()]);
  const store = createStore({ api });
  await store.load();
  await store.importTasks({ mode: "merge", format: "json", data: [] });
  assert.ok(store.getState().notice);
  await store.setTaskStatus("t1", "done");
  assert.equal(store.getState().notice, null);
});

test("setLabelFilter acepta una etiqueta y cancela la edición; clearFilters la quita", async () => {
  const store = createStore({ api: plannerApi([base({ labels: ["a"] })]) });
  await store.load();
  store.startEdit("t1");
  store.setLabelFilter("a");
  assert.equal(store.getState().criteria.label, "a");
  assert.equal(store.getState().editingId, null);
  store.setLabelFilter("");
  store.setLabelFilter(5);
  assert.equal(store.getState().criteria.label, "a");
  store.clearFilters();
  assert.equal(store.getState().criteria.label, "all");
});

// --------------------------------------------------------------------------------------------- tablero y calendario

import { BOARD_COLUMNS, groupByStatus, monthGrid, monthOf, monthTitle, shiftMonth, tasksByDueDate } from "../../public/js/domain/tasks.js";

test("groupByStatus reparte en las tres columnas y conserva el orden", () => {
  const tasks = [full({ id: "a", status: "done" }), full({ id: "b" }), full({ id: "c", status: "in_progress" }), full({ id: "d" })];
  const groups = groupByStatus(tasks);
  assert.deepEqual(groups.todo.map((t) => t.id), ["b", "d"]);
  assert.deepEqual(groups.in_progress.map((t) => t.id), ["c"]);
  assert.deepEqual(groups.done.map((t) => t.id), ["a"]);
  assert.deepEqual(BOARD_COLUMNS.map((c) => c.status), ["todo", "in_progress", "done"]);
  assert.deepEqual(groupByStatus([]), { todo: [], in_progress: [], done: [] });
});

test("shiftMonth cruza años en ambos sentidos", () => {
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-03", 0), "2026-03");
  assert.equal(shiftMonth("2026-03", 25), "2028-04");
  assert.equal(shiftMonth("2026-03", -15), "2024-12");
});

test("monthTitle y monthOf", () => {
  assert.equal(monthTitle("2026-12"), "diciembre de 2026");
  assert.equal(monthTitle("2027-01"), "enero de 2027");
  assert.equal(monthOf("2026-12-04"), "2026-12");
});

test("monthGrid: 6 semanas de lunes a domingo, con los días de relleno de los meses vecinos", () => {
  const grid = monthGrid("2026-12"); // el 1 de diciembre de 2026 es martes
  assert.equal(grid.length, 6);
  assert.ok(grid.every((week) => week.length === 7));
  assert.equal(grid[0][0].date, "2026-11-30");
  assert.equal(grid[0][0].inMonth, false);
  assert.equal(grid[0][1].date, "2026-12-01");
  assert.equal(grid[0][1].inMonth, true);
  assert.equal(grid[4][3].date, "2026-12-31");
  assert.equal(grid[5][6].date, "2027-01-10");
  const inMonth = grid.flat().filter((d) => d.inMonth);
  assert.equal(inMonth.length, 31);
});

test("monthGrid: un mes que empieza en lunes y febrero bisiesto", () => {
  assert.equal(monthGrid("2026-06")[0][0].date, "2026-06-01"); // 1 de junio de 2026 es lunes
  assert.equal(monthGrid("2028-02").flat().filter((d) => d.inMonth).length, 29);
  assert.equal(monthGrid("2027-02").flat().filter((d) => d.inMonth).length, 28);
  assert.equal(monthGrid("2026-02")[0][0].date, "2026-01-26"); // 1 de febrero de 2026 es domingo
});

test("tasksByDueDate agrupa por fecha y omite las que no tienen", () => {
  const map = tasksByDueDate([full({ id: "a", dueDate: "2026-12-04" }), full({ id: "b", dueDate: "2026-12-04" }), full({ id: "c", dueDate: "2026-12-05" }), full({ id: "d" })]);
  assert.deepEqual(map.get("2026-12-04").map((t) => t.id), ["a", "b"]);
  assert.deepEqual(map.get("2026-12-05").map((t) => t.id), ["c"]);
  assert.equal(map.size, 2);
});

test("setView acepta lista, tablero y calendario; ignora el resto y cierra la edición al salir de la lista", async () => {
  const store = createStore({ api: plannerApi([base()]) });
  await store.load();
  assert.equal(store.getState().view, "list");
  store.startEdit("t1");
  store.setView("board");
  assert.equal(store.getState().view, "board");
  assert.equal(store.getState().editingId, null);
  store.setView("calendar");
  store.setView("raro");
  store.setView(undefined);
  assert.equal(store.getState().view, "calendar");
  store.setView("list");
  assert.equal(store.getState().view, "list");
});

test("el calendario se mueve por meses y vuelve al actual", () => {
  const store = createStore({ api: plannerApi() });
  store.shiftMonth(1);
  store.shiftMonth(1);
  store.shiftMonth(-3);
  assert.equal(store.getState().monthOffset, -1);
  store.shiftMonth(0);
  store.shiftMonth(1.5);
  store.shiftMonth(Number.NaN);
  assert.equal(store.getState().monthOffset, -1);
  store.resetMonth();
  assert.equal(store.getState().monthOffset, 0);
});

test("openForEdit cambia a la lista y abre el editor; un id inexistente no hace nada", async () => {
  const store = createStore({ api: plannerApi([base()]) });
  await store.load();
  store.setView("calendar");
  store.openForEdit("nope");
  assert.equal(store.getState().view, "calendar");
  assert.equal(store.getState().editingId, null);
  store.openForEdit("t1");
  assert.equal(store.getState().view, "list");
  assert.equal(store.getState().editingId, "t1");
});
