// Estadísticas de las tareas. Es una función PURA: recibe las tareas y el instante actual y devuelve un informe, sin
// tocar la base de datos ni el reloj. Así se prueba con datos inventados y el resultado es siempre reproducible.
//
// Convenciones:
//  - «A tiempo» = la tarea se completó en la fecha límite o antes (se compara el día UTC de `completedAt` con `dueDate`).
//  - «Vencida» = sin completar y con fecha límite anterior a hoy.
//  - El tiempo de ciclo es `completedAt - createdAt`; el tiempo trabajado es el del cronómetro (`timeSpentMs`).
import { addPeriod, isoDateOf } from "./dates.js";

const DAY_MS = 86_400_000;
const WEEKS = 8;
const TOP = 8;

/** @typedef {import("../services/task.service.js").Task} Task */

/** @param {number[]} values @returns {number | null} */
const average = (values) => (values.length === 0 ? null : Math.round(values.reduce((sum, v) => sum + v, 0) / values.length));

/** @param {number[]} values @returns {number | null} */
function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return Math.round(sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2);
}

/** Porcentaje con un decimal, o null si no hay base. @param {number} part @param {number} whole */
const percent = (part, whole) => (whole === 0 ? null : Math.round((part / whole) * 1000) / 10);

/** Días de diferencia entre dos fechas ISO (positivo si `a` es posterior a `b`). @param {string} a @param {string} b */
const daysBetween = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / DAY_MS);

/** Lunes de la semana (UTC) de una fecha ISO. @param {string} iso */
function mondayOf(iso) {
  const weekday = (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = lunes
  const date = new Date(Date.parse(iso) - weekday * DAY_MS);
  return date.toISOString().slice(0, 10);
}

/**
 * Tiempo que lleva contando el cronómetro de una tarea, incluido el tramo en curso.
 * @param {Task} task @param {number} now
 */
const trackedMs = (task, now) => task.timeSpentMs + (task.timerStartedAt === null ? 0 : Math.max(0, now - task.timerStartedAt));

/**
 * Agrupa por una clave (o varias por tarea) y resume cada grupo.
 * @param {Task[]} tasks @param {(task: Task) => string[]} keysOf @param {number} now
 */
function groupBy(tasks, keysOf, now) {
  /** @type {Map<string, { total: number, done: number, timeMs: number }>} */
  const groups = new Map();
  for (const task of tasks) {
    for (const key of keysOf(task)) {
      const group = groups.get(key) ?? { total: 0, done: 0, timeMs: 0 };
      group.total += 1;
      if (task.status === "done") group.done += 1;
      group.timeMs += trackedMs(task, now);
      groups.set(key, group);
    }
  }
  return [...groups.entries()]
    .map(([name, group]) => ({ name, ...group }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
    .slice(0, TOP);
}

/**
 * @param {Task[]} tasks
 * @param {number} now Instante actual (ms).
 */
export function computeStats(tasks, now) {
  const today = isoDateOf(now);
  const done = tasks.filter((task) => task.status === "done");
  const open = tasks.filter((task) => task.status !== "done");

  // --- Plazos -----------------------------------------------------------------------------------
  const finished = done.filter((task) => task.completedAt !== null);
  const withDeadline = finished.filter((task) => task.dueDate !== null);
  /** @param {Task} task */
  const lateDays = (task) => daysBetween(isoDateOf(/** @type {number} */ (task.completedAt)), /** @type {string} */ (task.dueDate));
  const onTime = withDeadline.filter((task) => lateDays(task) <= 0);
  const late = withDeadline.filter((task) => lateDays(task) > 0);
  const overdue = open.filter((task) => task.dueDate !== null && task.dueDate < today);
  const nextWeek = addPeriod(today, "weekly");

  // --- Tiempos de ciclo --------------------------------------------------------------------------
  const cycleTimes = finished.map((task) => Math.max(0, /** @type {number} */ (task.completedAt) - task.createdAt));
  const tracked = tasks.filter((task) => trackedMs(task, now) > 0);

  // --- Tendencia semanal (últimas 8 semanas, de la más antigua a la actual) ----------------------
  const currentMonday = mondayOf(today);
  const mondays = Array.from({ length: WEEKS }, (_, i) => isoDateOf(Date.parse(currentMonday) - (WEEKS - 1 - i) * 7 * DAY_MS));
  const weekly = mondays.map((weekStart) => ({ weekStart, created: 0, completed: 0, timeMs: 0 }));
  /** @param {number} ms */
  const weekIndex = (ms) => mondays.indexOf(mondayOf(isoDateOf(ms)));
  for (const task of tasks) {
    const created = weekIndex(task.createdAt);
    if (created >= 0) weekly[created].created += 1;
    if (task.completedAt !== null) {
      const completed = weekIndex(task.completedAt);
      if (completed >= 0) {
        weekly[completed].completed += 1;
        weekly[completed].timeMs += task.timeSpentMs;
      }
    }
  }

  // --- Subtareas ---------------------------------------------------------------------------------
  const checklistItems = tasks.flatMap((task) => task.checklist);

  // --- Últimas completadas -----------------------------------------------------------------------
  const recentlyCompleted = [...finished]
    .sort((a, b) => /** @type {number} */ (b.completedAt) - /** @type {number} */ (a.completedAt))
    .slice(0, 10)
    .map((task) => ({
      id: task.id,
      title: task.title,
      priority: task.priority,
      completedAt: task.completedAt,
      cycleTimeMs: Math.max(0, /** @type {number} */ (task.completedAt) - task.createdAt),
      timeSpentMs: task.timeSpentMs,
      dueDate: task.dueDate,
      onTime: task.dueDate === null ? null : lateDays(task) <= 0,
      daysLate: task.dueDate === null ? null : Math.max(0, lateDays(task)),
    }));

  return {
    generatedAt: now,
    totals: {
      total: tasks.length,
      todo: tasks.filter((task) => task.status === "todo").length,
      inProgress: tasks.filter((task) => task.status === "in_progress").length,
      done: done.length,
      completionRate: percent(done.length, tasks.length),
      overdue: overdue.length,
      dueToday: open.filter((task) => task.dueDate === today).length,
      dueNext7Days: open.filter((task) => task.dueDate !== null && task.dueDate >= today && task.dueDate <= nextWeek).length,
      withoutDueDate: open.filter((task) => task.dueDate === null).length,
      recurring: tasks.filter((task) => task.recurrence !== null).length,
    },
    deadlines: {
      evaluated: withDeadline.length,
      onTime: onTime.length,
      late: late.length,
      onTimeRate: percent(onTime.length, withDeadline.length),
      averageDaysLate: average(late.map(lateDays)),
      maxDaysLate: late.length === 0 ? null : Math.max(...late.map(lateDays)),
    },
    cycleTime: {
      samples: cycleTimes.length,
      averageMs: average(cycleTimes),
      medianMs: median(cycleTimes),
      fastestMs: cycleTimes.length === 0 ? null : Math.min(...cycleTimes),
      slowestMs: cycleTimes.length === 0 ? null : Math.max(...cycleTimes),
    },
    timeTracking: {
      totalMs: tasks.reduce((sum, task) => sum + trackedMs(task, now), 0),
      tasksTracked: tracked.length,
      averagePerTaskMs: average(tracked.map((task) => trackedMs(task, now))),
      runningTimers: tasks.filter((task) => task.timerStartedAt !== null).length,
    },
    checklist: {
      items: checklistItems.length,
      done: checklistItems.filter((item) => item.done).length,
      progressRate: percent(checklistItems.filter((item) => item.done).length, checklistItems.length),
    },
    byPriority: ["high", "medium", "low"].map((name) => {
      const group = tasks.filter((task) => task.priority === name);
      return { name, total: group.length, done: group.filter((task) => task.status === "done").length, timeMs: group.reduce((sum, task) => sum + trackedMs(task, now), 0) };
    }),
    byLabel: groupBy(tasks, (task) => task.labels, now),
    byAssignee: groupBy(tasks, (task) => (task.assignee === null ? [] : [task.assignee]), now),
    weekly,
    recentlyCompleted,
  };
}

// --- Informe con filtros (lo que consume el panel) -------------------------------------------------------------

/**
 * @typedef {object} StatsFilters
 * @property {"low" | "medium" | "high"} [priority]
 * @property {string} [label] Etiqueta exacta.
 * @property {string} [assignee] Responsable exacto.
 * @property {string} [from] Fecha de creación mínima (`AAAA-MM-DD`, incluida).
 * @property {string} [to] Fecha de creación máxima (`AAAA-MM-DD`, incluida).
 */

/**
 * Se queda con las tareas que cumplen TODOS los filtros. El periodo (`from`/`to`) se aplica a la fecha de creación
 * (en UTC, como el resto de fechas de las estadísticas).
 * @param {Task[]} tasks @param {StatsFilters} filters
 */
export function filterForStats(tasks, filters) {
  return tasks.filter((task) => {
    if (filters.priority !== undefined && task.priority !== filters.priority) return false;
    if (filters.label !== undefined && !task.labels.includes(filters.label)) return false;
    if (filters.assignee !== undefined && task.assignee !== filters.assignee) return false;
    const created = isoDateOf(task.createdAt);
    if (filters.from !== undefined && created < filters.from) return false;
    if (filters.to !== undefined && created > filters.to) return false;
    return true;
  });
}

/** Valores distintos, ordenados (para rellenar los selectores del panel). @param {string[]} values */
const distinctSorted = (values) => [...new Set(values)].sort((a, b) => a.localeCompare(b, "es"));

/**
 * Informe completo: las estadísticas de las tareas filtradas, los filtros aplicados y las opciones disponibles
 * (calculadas sobre TODAS las tareas, para que un filtro nunca esconda las opciones que permitirían quitarlo).
 * @param {Task[]} tasks Todas las tareas. @param {StatsFilters} filters @param {number} now
 */
export function buildReport(tasks, filters, now) {
  return {
    ...computeStats(filterForStats(tasks, filters), now),
    filters,
    facets: {
      labels: distinctSorted(tasks.flatMap((task) => task.labels)),
      assignees: distinctSorted(tasks.flatMap((task) => (task.assignee === null ? [] : [task.assignee]))),
    },
  };
}
