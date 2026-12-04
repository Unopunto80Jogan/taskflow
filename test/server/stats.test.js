// Estadísticas: función pura, probada con tareas inventadas y un reloj fijo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeStats } from "../../server/src/domain/stats.js";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 4, 12, 0, 0); // viernes 4 de diciembre de 2026

/** @param {Partial<import("../../server/src/services/task.service.js").Task>} over */
const task = (over = {}) => ({
  id: String(Math.random()),
  title: "t",
  description: "",
  completed: false,
  status: /** @type {const} */ ("todo"),
  priority: /** @type {const} */ ("medium"),
  createdAt: NOW - 10 * DAY,
  startDate: null,
  dueDate: null,
  completedAt: null,
  labels: [],
  checklist: [],
  assignee: null,
  timeSpentMs: 0,
  timerStartedAt: null,
  recurrence: null,
  ...over,
});

const done = (over = {}) => task({ status: "done", completed: true, completedAt: NOW - DAY, ...over });

test("sin tareas: todo a cero y los promedios son null (no NaN)", () => {
  const stats = computeStats([], NOW);
  assert.equal(stats.totals.total, 0);
  assert.equal(stats.totals.completionRate, null);
  assert.equal(stats.deadlines.onTimeRate, null);
  assert.equal(stats.cycleTime.averageMs, null);
  assert.equal(stats.cycleTime.fastestMs, null);
  assert.equal(stats.timeTracking.totalMs, 0);
  assert.equal(stats.weekly.length, 8);
  assert.deepEqual(stats.recentlyCompleted, []);
});

test("totales por estado, vencidas, para hoy y próximos 7 días", () => {
  const stats = computeStats(
    [
      task({ dueDate: "2026-12-01" }), // vencida
      task({ status: "in_progress", dueDate: "2026-12-04" }), // hoy
      task({ dueDate: "2026-12-11" }), // dentro de 7 días (incluido)
      task({ dueDate: "2026-12-12" }), // fuera
      task(),
      done({ dueDate: "2026-11-01" }), // completada: no cuenta como vencida
    ],
    NOW,
  );
  assert.deepEqual(
    [stats.totals.total, stats.totals.todo, stats.totals.inProgress, stats.totals.done],
    [6, 4, 1, 1],
  );
  assert.equal(stats.totals.overdue, 1);
  assert.equal(stats.totals.dueToday, 1);
  assert.equal(stats.totals.dueNext7Days, 2);
  assert.equal(stats.totals.withoutDueDate, 1);
  assert.equal(stats.totals.completionRate, 16.7);
});

test("plazos: a tiempo si se completa el día límite o antes; días de retraso", () => {
  const stats = computeStats(
    [
      done({ dueDate: "2026-12-03", completedAt: Date.UTC(2026, 11, 3, 23, 0) }), // el mismo día: a tiempo
      done({ dueDate: "2026-12-10", completedAt: Date.UTC(2026, 11, 3, 8, 0) }), // antes
      done({ dueDate: "2026-12-01", completedAt: Date.UTC(2026, 11, 4, 1, 0) }), // 3 días tarde
      done({ dueDate: "2026-12-02", completedAt: Date.UTC(2026, 11, 3, 1, 0) }), // 1 día tarde
      done({ dueDate: null }), // sin plazo: no se evalúa
    ],
    NOW,
  );
  assert.equal(stats.deadlines.evaluated, 4);
  assert.equal(stats.deadlines.onTime, 2);
  assert.equal(stats.deadlines.late, 2);
  assert.equal(stats.deadlines.onTimeRate, 50);
  assert.equal(stats.deadlines.averageDaysLate, 2);
  assert.equal(stats.deadlines.maxDaysLate, 3);
});

test("tiempo de ciclo: media, mediana, más rápida y más lenta", () => {
  const stats = computeStats(
    [done({ createdAt: NOW - 3 * DAY, completedAt: NOW - 2 * DAY }), done({ createdAt: NOW - 5 * DAY, completedAt: NOW - 2 * DAY }), done({ createdAt: NOW - 10 * DAY, completedAt: NOW - 2 * DAY }), task()],
    NOW,
  );
  assert.equal(stats.cycleTime.samples, 3);
  assert.equal(stats.cycleTime.fastestMs, DAY);
  assert.equal(stats.cycleTime.slowestMs, 8 * DAY);
  assert.equal(stats.cycleTime.medianMs, 3 * DAY);
  assert.equal(stats.cycleTime.averageMs, 4 * DAY);
});

test("la mediana con cantidad par es la media de las dos centrales", () => {
  const stats = computeStats([done({ createdAt: NOW - 2 * DAY, completedAt: NOW - DAY }), done({ createdAt: NOW - 4 * DAY, completedAt: NOW - DAY })], NOW);
  assert.equal(stats.cycleTime.medianMs, 2 * DAY);
});

test("tiempo trabajado: suma el tramo del cronómetro en marcha", () => {
  const stats = computeStats([task({ timeSpentMs: 60_000 }), task({ timerStartedAt: NOW - 30_000 }), task()], NOW);
  assert.equal(stats.timeTracking.totalMs, 90_000);
  assert.equal(stats.timeTracking.tasksTracked, 2);
  assert.equal(stats.timeTracking.averagePerTaskMs, 45_000);
  assert.equal(stats.timeTracking.runningTimers, 1);
});

test("agrupaciones: prioridad (alta, media, baja), etiquetas y responsables", () => {
  const stats = computeStats(
    [
      task({ priority: "high", labels: ["web", "urgente"], assignee: "Ana", timeSpentMs: 1000 }),
      done({ priority: "high", labels: ["web"], assignee: "Ana" }),
      task({ priority: "low", labels: ["casa"] }),
    ],
    NOW,
  );
  assert.deepEqual(stats.byPriority.map((g) => [g.name, g.total, g.done]), [["high", 2, 1], ["medium", 0, 0], ["low", 1, 0]]);
  assert.deepEqual(stats.byLabel[0], { name: "web", total: 2, done: 1, timeMs: 1000 });
  assert.equal(stats.byLabel.length, 3);
  assert.deepEqual(stats.byAssignee, [{ name: "Ana", total: 2, done: 1, timeMs: 1000 }]);
});

test("subtareas: progreso global", () => {
  const stats = computeStats([task({ checklist: [{ id: "a", text: "x", done: true }, { id: "b", text: "y", done: false }] }), task({ checklist: [{ id: "c", text: "z", done: true }] })], NOW);
  assert.deepEqual(stats.checklist, { items: 3, done: 2, progressRate: 66.7 });
});

test("tendencia semanal: 8 semanas de lunes a domingo, la última es la actual", () => {
  const stats = computeStats(
    [
      task({ createdAt: Date.UTC(2026, 11, 1) }), // martes de esta semana
      done({ createdAt: Date.UTC(2026, 10, 20), completedAt: Date.UTC(2026, 11, 2), timeSpentMs: 5000 }),
      done({ createdAt: Date.UTC(2026, 10, 20), completedAt: Date.UTC(2026, 10, 29) }), // semana del 23 de noviembre
      done({ createdAt: Date.UTC(2020, 0, 1), completedAt: Date.UTC(2020, 0, 2) }), // fuera de la ventana
    ],
    NOW,
  );
  assert.equal(stats.weekly[7].weekStart, "2026-11-30");
  assert.equal(stats.weekly[0].weekStart, "2026-10-12");
  assert.deepEqual(stats.weekly[7], { weekStart: "2026-11-30", created: 1, completed: 1, timeMs: 5000 });
  assert.equal(stats.weekly[6].completed, 1);
  assert.equal(stats.weekly.reduce((sum, w) => sum + w.completed, 0), 2);
});

test("el domingo pertenece a la semana que empezó el lunes anterior", () => {
  const sunday = Date.UTC(2026, 11, 6, 10);
  const stats = computeStats([], sunday);
  assert.equal(stats.weekly[7].weekStart, "2026-11-30");
});

test("últimas completadas: más recientes primero, máximo 10, con plazo y retraso", () => {
  const many = Array.from({ length: 12 }, (_, i) => done({ title: `t${i}`, completedAt: NOW - (i + 1) * 1000, createdAt: NOW - DAY }));
  const stats = computeStats([...many, done({ title: "tarde", dueDate: "2026-12-01", completedAt: NOW - 1 })], NOW);
  assert.equal(stats.recentlyCompleted.length, 10);
  assert.equal(stats.recentlyCompleted[0].title, "tarde");
  assert.equal(stats.recentlyCompleted[0].onTime, false);
  assert.equal(stats.recentlyCompleted[0].daysLate, 3);
  assert.equal(stats.recentlyCompleted[1].onTime, null);
  assert.equal(stats.recentlyCompleted[1].daysLate, null);
});

test("una tarea completada sin completedAt (dato antiguo) no rompe ni cuenta en tiempos", () => {
  const stats = computeStats([task({ status: "done", completed: true, completedAt: null })], NOW);
  assert.equal(stats.totals.done, 1);
  assert.equal(stats.cycleTime.samples, 0);
  assert.equal(stats.deadlines.evaluated, 0);
});

// --------------------------------------------------------------------------------------------- filtros del informe

import { buildReport, filterForStats } from "../../server/src/domain/stats.js";
import { validateStatsQuery } from "../../server/src/validators/stats.validator.js";

test("filterForStats combina prioridad, etiqueta, responsable y periodo de creación (extremos incluidos)", () => {
  const tasks = [
    task({ id: "a", priority: "high", labels: ["web"], assignee: "Ana", createdAt: Date.UTC(2026, 11, 1, 23, 59) }),
    task({ id: "b", priority: "high", labels: ["web", "casa"], assignee: "Luis", createdAt: Date.UTC(2026, 11, 3) }),
    task({ id: "c", priority: "low", labels: ["casa"], assignee: "Ana", createdAt: Date.UTC(2026, 11, 3, 8) }),
    task({ id: "d", createdAt: Date.UTC(2026, 10, 1) }),
  ];
  const ids = (filters) => filterForStats(tasks, filters).map((t) => t.id);
  assert.deepEqual(ids({}), ["a", "b", "c", "d"]);
  assert.deepEqual(ids({ priority: "high" }), ["a", "b"]);
  assert.deepEqual(ids({ label: "web" }), ["a", "b"]);
  assert.deepEqual(ids({ label: "casa", assignee: "Ana" }), ["c"]);
  assert.deepEqual(ids({ from: "2026-12-01", to: "2026-12-01" }), ["a"], "periodo de un solo día");
  assert.deepEqual(ids({ from: "2026-12-02" }), ["b", "c"]);
  assert.deepEqual(ids({ to: "2026-11-30" }), ["d"]);
  assert.deepEqual(ids({ priority: "high", label: "web", from: "2026-12-02" }), ["b"]);
  assert.deepEqual(ids({ assignee: "Nadie" }), []);
});

test("buildReport calcula con las tareas filtradas pero ofrece las opciones de TODAS", () => {
  const tasks = [task({ id: "a", priority: "high", labels: ["web", "Árbol"], assignee: "Ana" }), task({ id: "b", labels: ["casa"], assignee: "Zoe" }), task({ id: "c" })];
  const report = buildReport(tasks, { priority: "high" }, NOW);
  assert.equal(report.totals.total, 1);
  assert.deepEqual(report.filters, { priority: "high" });
  assert.deepEqual(report.facets, { labels: ["Árbol", "casa", "web"], assignees: ["Ana", "Zoe"] });
  assert.equal(buildReport([], {}, NOW).totals.total, 0);
});

test("validateStatsQuery acepta filtros válidos, ignora los vacíos y recorta espacios", () => {
  assert.deepEqual(validateStatsQuery({}), { ok: true, value: {} });
  assert.deepEqual(validateStatsQuery({ priority: "low", label: " web ", assignee: "Ana", from: "2026-12-01", to: "2026-12-31" }), {
    ok: true,
    value: { priority: "low", label: "web", assignee: "Ana", from: "2026-12-01", to: "2026-12-31" },
  });
  assert.deepEqual(validateStatsQuery({ priority: "", label: "" }), { ok: true, value: {} });
});

test("validateStatsQuery rechaza lo desconocido, repetido o fuera de rango", () => {
  const fields = (query) => {
    const result = validateStatsQuery(query);
    return result.ok ? [] : result.errors.map((e) => e.field);
  };
  assert.deepEqual(fields({ otro: "x" }), ["otro"]);
  assert.deepEqual(fields({ priority: "urgente" }), ["priority"]);
  assert.deepEqual(fields({ priority: ["low", "high"] }), ["priority"]);
  assert.deepEqual(fields({ label: "x".repeat(31) }), ["label"]);
  assert.deepEqual(fields({ assignee: "x".repeat(61) }), ["assignee"]);
  assert.deepEqual(fields({ from: "2026-02-30" }), ["from"]);
  assert.deepEqual(fields({ to: "ayer" }), ["to"]);
  assert.deepEqual(fields({ from: "2026-12-10", to: "2026-12-01" }), ["to"]);
  assert.deepEqual(fields({ from: "2026-12-01", to: "2026-12-01" }), [], "un periodo de un solo día es válido");
  assert.deepEqual(fields({ label: " " }), ["label"], "solo espacios = vacío tras recortar");
});
