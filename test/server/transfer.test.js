// Exportar e importar: formatos, validación estricta, CSV (comillas, delimitador, inyección de fórmulas).
import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_IMPORT_TASKS, parseCsvRows, parseImport, toCsv, toJson } from "../../server/src/services/transfer.js";

/** @param {Partial<import("../../server/src/services/task.service.js").Task>} over */
const task = (over = {}) => ({
  id: "x",
  title: "Informe",
  description: "Notas",
  completed: false,
  status: /** @type {const} */ ("todo"),
  priority: /** @type {const} */ ("high"),
  createdAt: Date.UTC(2026, 11, 1),
  startDate: "2026-12-01",
  dueDate: "2026-12-10",
  completedAt: null,
  labels: ["web", "urgente"],
  checklist: [{ id: "a", text: "Borrador", done: true }, { id: "b", text: "Revisar", done: false }],
  assignee: "Ana",
  timeSpentMs: 5000,
  timerStartedAt: null,
  recurrence: /** @type {const} */ ("weekly"),
  ...over,
});

test("toJson incluye formato, versión, fecha y las tareas", () => {
  const parsed = JSON.parse(toJson([task()], Date.UTC(2026, 11, 4)));
  assert.equal(parsed.format, "taskflow-tasks");
  assert.equal(parsed.version, 1);
  assert.equal(parsed.exportedAt, "2026-12-04T00:00:00.000Z");
  assert.equal(parsed.tasks.length, 1);
});

test("toCsv: BOM, cabecera, CRLF y una fila por tarea", () => {
  const csv = toCsv([task()]);
  assert.ok(csv.startsWith("﻿title,description,status,priority,"));
  const lines = csv.split("\r\n");
  assert.equal(lines.length, 3); // cabecera, fila y final vacío
  assert.match(lines[1], /^Informe,Notas,todo,high,2026-12-01,2026-12-10,"web;urgente",Ana,weekly,\[x\] Borrador \| \[ \] Revisar,2026-12-01T00:00:00.000Z,,5000$/);
});

test("toCsv entrecomilla comas, comillas y saltos de línea", () => {
  const csv = toCsv([task({ title: 'Dijo "hola", y se fue', description: "línea 1\nlínea 2" })]);
  assert.ok(csv.includes('"Dijo ""hola"", y se fue"'));
  assert.ok(csv.includes('"línea 1\nlínea 2"'));
});

test("toCsv neutraliza fórmulas (CSV injection) y la importación restaura el texto", () => {
  for (const evil of ["=HYPERLINK(\"http://x\")", "+1+1", "-2+3", "@SUM(A1)"]) {
    const csv = toCsv([task({ title: evil })]);
    assert.ok(csv.split("\r\n")[1].startsWith(`'${evil.replace(/"/g, '""')}`) || csv.split("\r\n")[1].startsWith(`"'${evil.replace(/"/g, '""')}`), evil);
    const back = parseImport({ format: "csv", data: csv });
    assert.equal(back.ok, true);
    assert.equal(back.ok && back.tasks[0].title, evil);
  }
});

test("ida y vuelta por CSV conserva todos los campos", () => {
  const original = task({ status: "done", completed: true, completedAt: Date.UTC(2026, 11, 3), description: 'con "comillas", comas\ny saltos', labels: ["a b", "c"] });
  const result = parseImport({ format: "csv", data: toCsv([original]) });
  assert.equal(result.ok, true);
  assert.deepEqual(result.ok && result.tasks[0], {
    title: "Informe",
    description: 'con "comillas", comas\ny saltos',
    status: "done",
    priority: "high",
    startDate: "2026-12-01",
    dueDate: "2026-12-10",
    labels: ["a b", "c"],
    assignee: "Ana",
    recurrence: "weekly",
    checklist: [{ text: "Borrador", done: true }, { text: "Revisar", done: false }],
    createdAt: Date.UTC(2026, 11, 1),
    completedAt: Date.UTC(2026, 11, 3),
    timeSpentMs: 5000,
  });
});

test("ida y vuelta por JSON (formato propio) ignora id, completed y cronómetro", () => {
  const exported = JSON.parse(toJson([task({ timerStartedAt: 123 })], 0));
  const result = parseImport({ data: exported });
  assert.equal(result.ok, true);
  const imported = /** @type {any} */ (result).tasks[0];
  assert.equal("id" in imported, false);
  assert.equal("timerStartedAt" in imported, false);
  assert.equal(imported.title, "Informe");
});

test("acepta una lista suelta en «tasks» y aplica la prioridad por defecto", () => {
  const result = parseImport({ tasks: [{ title: "Solo título" }] });
  assert.deepEqual(result, { ok: true, tasks: [{ title: "Solo título", priority: "medium" }] });
});

test("CSV con punto y coma (Excel en español) y columnas desordenadas", () => {
  const result = parseImport({ format: "csv", data: "priority;title;dueDate\r\nlow;Pagar luz;2026-12-20\r\n" });
  assert.deepEqual(result, { ok: true, tasks: [{ priority: "low", title: "Pagar luz", dueDate: "2026-12-20" }] });
});

test("rechaza cuerpos y formatos inválidos", () => {
  for (const body of [null, [], "x", 5]) assert.equal(parseImport(body).ok, false);
  assert.equal(parseImport({ format: "xml", data: "" }).ok, false);
  assert.equal(parseImport({ tasks: [] }).ok, false);
  assert.equal(parseImport({ tasks: "no" }).ok, false);
  assert.equal(parseImport({ tasks: [{ title: "a" }], otro: 1 }).ok, false);
  assert.equal(parseImport({ format: "csv" }).ok, false);
  assert.equal(parseImport({ format: "csv", data: "" }).ok, false);
  assert.equal(parseImport({ format: "csv", data: "descripcion\r\nx" }).ok, false, "sin columna title");
  assert.equal(parseImport({ format: "csv", data: "title,raro\r\na,b" }).ok, false, "columna desconocida");
  assert.equal(parseImport({ format: "csv", data: 'title\r\n"sin cerrar' }).ok, false);
  assert.equal(parseImport({ data: { format: "taskflow-tasks", version: 99, tasks: [{ title: "a" }] } }).ok, false, "versión desconocida");
});

test("valida cada campo con la misma regla que la API y señala fila y campo", () => {
  const result = parseImport({
    tasks: [{ title: "ok" }, { title: "", priority: "urgente" }, { title: "x", dueDate: "2026-02-30" }, { description: "sin título" }, { title: "y", raro: 1 }, 5],
  });
  assert.equal(result.ok, false);
  const fields = /** @type {any} */ (result).errors.map((/** @type {any} */ e) => e.field);
  for (const expected of ["tasks[1].title", "tasks[1].priority", "tasks[2].dueDate", "tasks[3].title", "tasks[4].raro", "tasks[5]"]) {
    assert.ok(fields.includes(expected), expected);
  }
  assert.equal(fields.some((/** @type {string} */ f) => f.startsWith("tasks[0]")), false);
});

test("coherencia entre fechas y del histórico", () => {
  const dates = parseImport({ tasks: [{ title: "a", startDate: "2026-12-10", dueDate: "2026-12-01" }] });
  assert.equal(dates.ok, false);
  const history = parseImport({ tasks: [{ title: "a", status: "done", createdAt: 2000, completedAt: 1000 }] });
  assert.equal(history.ok, false);
  for (const bad of [{ createdAt: -1 }, { createdAt: 1.5 }, { createdAt: "ayer" }, { timeSpentMs: -5 }, { timeSpentMs: 1e15 }, { completedAt: "x" }, { createdAt: Date.UTC(2200, 0, 1) }]) {
    assert.equal(parseImport({ tasks: [{ title: "a", ...bad }] }).ok, false, JSON.stringify(bad));
  }
});

test("límite de tareas por importación y de errores devueltos", () => {
  const many = Array.from({ length: MAX_IMPORT_TASKS + 1 }, () => ({ title: "a" }));
  assert.equal(parseImport({ tasks: many }).ok, false);
  assert.equal(parseImport({ tasks: many.slice(0, MAX_IMPORT_TASKS) }).ok, true);
  const bad = parseImport({ tasks: Array.from({ length: 200 }, () => ({})) });
  assert.equal(bad.ok === false && bad.errors.length, 50);
});

test("parseCsvRows: CRLF, CR suelto, líneas vacías y último campo sin salto final", () => {
  assert.deepEqual(parseCsvRows("a,b\r\n\r\nc,d", ","), [["a", "b"], ["c", "d"]]);
  assert.deepEqual(parseCsvRows("a,b\rc,d\n", ","), [["a", "b"], ["c", "d"]]);
  assert.deepEqual(parseCsvRows('"a,b",""""\n', ","), [["a,b", '"']]);
  assert.deepEqual(parseCsvRows("", ","), []);
});
