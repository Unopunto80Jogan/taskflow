// Lógica pura de tareas en el CLIENTE: filtrado, búsqueda, estadísticas y saneado de datos externos.
// Las reglas de escritura (crear, completar, editar, borrar) viven en el servidor; aquí nada usa el DOM ni la red
// y NINGUNA función muta sus argumentos.
import { MAX_ASSIGNEE_LENGTH, MAX_DESCRIPTION_LENGTH, MAX_LABELS, MAX_LABEL_LENGTH, MAX_TITLE_LENGTH, isIsoDate, isPriority, isRecurrence, isStatus } from "./validation.js";

/** @typedef {import("./validation.js").Priority} Priority */

/**
 * Una tarea.
 * @typedef {object} Task
 * @property {string} id Identificador único.
 * @property {string} title Texto de la tarea (1 a 120 caracteres, ya normalizado).
 * @property {boolean} completed `true` si está completada.
 * @property {Priority} priority Prioridad.
 * @property {number} createdAt Marca de tiempo de creación, en milisegundos.
 * @property {string} description Notas (texto plano).
 * @property {import("./validation.js").Status} status Por hacer, en curso o hecha (`completed` es «status === done»).
 * @property {string | null} startDate `AAAA-MM-DD`.
 * @property {string | null} dueDate Fecha límite `AAAA-MM-DD`.
 * @property {number | null} completedAt Instante en que se completó.
 * @property {string[]} labels Etiquetas.
 * @property {Array<{ id: string, text: string, done: boolean }>} checklist Subtareas.
 * @property {string | null} assignee Responsable.
 * @property {number} timeSpentMs Tiempo cronometrado (sin contar el tramo en curso).
 * @property {number | null} timerStartedAt Instante en que arrancó el cronómetro, o `null` si está parado.
 * @property {import("./validation.js").Recurrence | null} recurrence Repetición.
 */

/** @typedef {"all" | "pending" | "completed"} StatusFilter */

/**
 * Estadísticas del panel lateral.
 * @typedef {object} Stats
 * @property {number} total Número de tareas.
 * @property {number} completed Tareas completadas.
 * @property {number} pending Tareas pendientes.
 * @property {number} progress Porcentaje de completadas, entero de 0 a 100.
 */

/** Filtros de estado válidos. */
export const STATUS_FILTERS = Object.freeze(/** @type {const} */ (["all", "pending", "completed"]));

/**
 * Indica si un valor es un filtro de estado válido.
 * @param {unknown} value
 * @returns {value is StatusFilter}
 */
export function isStatusFilter(value) {
  return typeof value === "string" && STATUS_FILTERS.includes(/** @type {StatusFilter} */ (value));
}

/** @typedef {"all" | Priority} PriorityFilter */

/**
 * Criterios para filtrar la lista. Todos son opcionales; los que faltan no filtran.
 * @typedef {object} Criteria
 * @property {StatusFilter} [status] Estado: `all`, `pending` o `completed`.
 * @property {PriorityFilter} [priority] Prioridad exacta o `all`.
 * @property {string} [query] Texto a buscar (título, notas, etiquetas y responsable).
 * @property {string} [label] Etiqueta exacta o `all`.
 */

/** Criterios que no filtran nada. */
export const DEFAULT_CRITERIA = Object.freeze(/** @type {const} */ ({ status: "all", priority: "all", query: "", label: "all" }));

/**
 * Normaliza un texto para buscar: sin tildes, en minúsculas y con los espacios colapsados.
 * Así "Árbol", "arbol" y "ÁRBOL" se consideran iguales.
 * @param {unknown} text
 * @returns {string}
 */
export function normalizeSearchText(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Indica si una tarea contiene TODAS las palabras de la búsqueda (sin importar el orden, las mayúsculas ni las
 * tildes) en su título, notas, etiquetas o responsable. Una búsqueda vacía coincide con todo.
 * @param {Pick<Task, "title"> & Partial<Pick<Task, "description" | "labels" | "assignee">>} task
 * @param {string} query
 * @returns {boolean}
 */
export function matchesQuery(task, query) {
  const terms = normalizeSearchText(query).split(" ").filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = normalizeSearchText([task.title, task.description, ...(task.labels ?? []), task.assignee].filter(Boolean).join(" "));
  return terms.every((term) => haystack.includes(term));
}

/**
 * Filtra las tareas combinando estado, prioridad y búsqueda (todos los criterios se cumplen a la vez).
 * @param {readonly Task[]} tasks
 * @param {Criteria} [criteria]
 * @returns {Task[]} Array nuevo; el original no se modifica.
 */
export function filterTasks(tasks, criteria = {}) {
  const { status = "all", priority = "all", query = "", label = "all" } = criteria;
  return tasks.filter((task) => {
    if (status === "pending" && task.completed) return false;
    if (status === "completed" && !task.completed) return false;
    if (priority !== "all" && task.priority !== priority) return false;
    if (label !== "all" && !(task.labels ?? []).includes(label)) return false;
    return matchesQuery(task, query);
  });
}

/**
 * Indica si hay algún criterio de filtrado activo.
 * @param {Criteria} criteria
 * @returns {boolean}
 */
export function hasActiveCriteria(criteria) {
  return (criteria.status ?? "all") !== "all" || (criteria.priority ?? "all") !== "all" || (criteria.label ?? "all") !== "all" || normalizeSearchText(criteria.query) !== "";
}

/**
 * Calcula las estadísticas del panel lateral.
 * @param {readonly Task[]} tasks
 * @returns {Stats}
 */
export function getStats(tasks) {
  const total = tasks.length;
  const completed = tasks.filter((task) => task.completed).length;
  return {
    total,
    completed,
    pending: total - completed,
    progress: total === 0 ? 0 : Math.round((completed / total) * 100),
  };
}

/**
 * Comprueba que un valor desconocido (por ejemplo, leído de LocalStorage) tiene forma de tarea.
 * @param {unknown} value
 * @returns {value is Task}
 */
export function isTask(value) {
  if (typeof value !== "object" || value === null) return false;
  const task = /** @type {Record<string, unknown>} */ (value);
  return (
    typeof task.id === "string" &&
    task.id !== "" &&
    typeof task.title === "string" &&
    task.title.trim() !== "" &&
    task.title.length <= MAX_TITLE_LENGTH &&
    typeof task.completed === "boolean" &&
    isPriority(task.priority) &&
    typeof task.createdAt === "number" &&
    Number.isFinite(task.createdAt)
  );
}

/**
 * Convierte datos no fiables en una lista de tareas válida: descarta lo que no tiene forma de tarea
 * y los ids repetidos (se conserva la primera aparición).
 * @param {unknown} raw
 * @returns {Task[]}
 */
export function sanitizeTasks(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  /** @type {Task[]} */
  const result = [];
  for (const item of raw) {
    if (!isTask(item) || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(normalizeTask(item));
  }
  return result;
}

// --- Campos tipo Planner ---------------------------------------------------------------------------------------

/** @param {unknown} value @returns {number | null} */
const instantOrNull = (value) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null);

/**
 * Completa una tarea recibida con los valores por defecto de los campos nuevos (y descarta lo que no tenga forma
 * válida). Así el cliente funciona también con respuestas antiguas que solo traen los campos originales.
 * Solo se conservan las propiedades conocidas: lo demás se ignora.
 * @param {Task} item Una tarea que ya pasó `isTask`.
 * @returns {Task}
 */
export function normalizeTask(item) {
  const raw = /** @type {Record<string, any>} */ (item);
  const status = isStatus(raw.status) ? raw.status : item.completed ? "done" : "todo";
  const labels = Array.isArray(raw.labels) ? raw.labels.filter((/** @type {unknown} */ l) => typeof l === "string" && l !== "" && l.length <= MAX_LABEL_LENGTH).slice(0, MAX_LABELS) : [];
  const checklist = Array.isArray(raw.checklist)
    ? raw.checklist
        .filter((/** @type {any} */ c) => c && typeof c.id === "string" && typeof c.text === "string" && c.text !== "" && typeof c.done === "boolean")
        .map((/** @type {any} */ c) => ({ id: c.id, text: c.text, done: c.done }))
    : [];
  return {
    id: item.id,
    title: item.title,
    completed: status === "done",
    priority: item.priority,
    createdAt: item.createdAt,
    description: typeof raw.description === "string" ? raw.description.slice(0, MAX_DESCRIPTION_LENGTH) : "",
    status,
    startDate: isIsoDate(raw.startDate) ? raw.startDate : null,
    dueDate: isIsoDate(raw.dueDate) ? raw.dueDate : null,
    completedAt: instantOrNull(raw.completedAt),
    labels,
    checklist,
    assignee: typeof raw.assignee === "string" && raw.assignee !== "" && raw.assignee.length <= MAX_ASSIGNEE_LENGTH ? raw.assignee : null,
    timeSpentMs: instantOrNull(raw.timeSpentMs) ?? 0,
    timerStartedAt: instantOrNull(raw.timerStartedAt),
    recurrence: isRecurrence(raw.recurrence) ? raw.recurrence : null,
  };
}

/** Fecha ISO (UTC) de un instante. @param {number} ms */
export const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * Situación de una tarea respecto a su fecha límite. Las completadas nunca están «vencidas».
 * @param {Pick<Task, "dueDate" | "completed">} task
 * @param {string} today Fecha de hoy `AAAA-MM-DD`.
 * @returns {"none" | "overdue" | "today" | "soon" | "later"} `soon` = dentro de los próximos 3 días.
 */
export function dueState(task, today) {
  if (task.dueDate === null || task.completed) return "none";
  if (task.dueDate < today) return "overdue";
  if (task.dueDate === today) return "today";
  const soon = isoDay(Date.parse(today) + 3 * 86_400_000);
  return task.dueDate <= soon ? "soon" : "later";
}

/** Tiempo cronometrado, incluido el tramo en curso. @param {Pick<Task, "timeSpentMs" | "timerStartedAt">} task @param {number} now */
export function elapsedMs(task, now) {
  return task.timeSpentMs + (task.timerStartedAt === null ? 0 : Math.max(0, now - task.timerStartedAt));
}

/**
 * «1 h 05 min», «12 min 03 s», «45 s». @param {number} ms
 * @returns {string}
 */
export function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const two = (/** @type {number} */ n) => String(n).padStart(2, "0");
  if (hours > 0) return `${hours} h ${two(minutes)} min`;
  if (minutes > 0) return `${minutes} min ${two(seconds)} s`;
  return `${seconds} s`;
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «2026-12-04» → «4 dic 2026». @param {string} iso */
export function formatDate(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

/** Subtareas hechas y totales. @param {Pick<Task, "checklist">} task @returns {{ done: number, total: number }} */
export function checklistProgress(task) {
  return { done: task.checklist.filter((item) => item.done).length, total: task.checklist.length };
}

/** Etiquetas distintas de todas las tareas, ordenadas. @param {readonly Task[]} tasks @returns {string[]} */
export function collectLabels(tasks) {
  return [...new Set(tasks.flatMap((task) => task.labels))].sort((a, b) => a.localeCompare(b, "es"));
}

// --- Tablero y calendario --------------------------------------------------------------------------------------

/** Columnas del tablero, en orden. */
export const BOARD_COLUMNS = Object.freeze([
  { status: /** @type {const} */ ("todo"), label: "Por hacer" },
  { status: /** @type {const} */ ("in_progress"), label: "En curso" },
  { status: /** @type {const} */ ("done"), label: "Hecha" },
]);

/**
 * Reparte las tareas en las columnas del tablero conservando su orden.
 * @param {readonly Task[]} tasks
 * @returns {Record<"todo" | "in_progress" | "done", Task[]>}
 */
export function groupByStatus(tasks) {
  /** @type {Record<"todo" | "in_progress" | "done", Task[]>} */
  const groups = { todo: [], in_progress: [], done: [] };
  for (const task of tasks) groups[task.status].push(task);
  return groups;
}

const DAY_MS = 86_400_000;
const MONTH_NAMES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** Mes (`AAAA-MM`) de una fecha ISO. @param {string} iso */
export const monthOf = (iso) => iso.slice(0, 7);

/** Desplaza un mes `AAAA-MM` (admite negativos y cruza años). @param {string} month @param {number} delta @returns {string} */
export function shiftMonth(month, delta) {
  const [year, number] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, number - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}

/** «diciembre de 2026». @param {string} month */
export function monthTitle(month) {
  const [year, number] = month.split("-").map(Number);
  return `${MONTH_NAMES[number - 1]} de ${year}`;
}

/**
 * Cuadrícula de un mes: SIEMPRE 6 semanas de 7 días (lunes a domingo) para que no salte el alto al cambiar de mes.
 * @param {string} month `AAAA-MM`
 * @returns {Array<Array<{ date: string, inMonth: boolean }>>}
 */
export function monthGrid(month) {
  const [year, number] = month.split("-").map(Number);
  const first = Date.UTC(year, number - 1, 1);
  const offset = (new Date(first).getUTCDay() + 6) % 7; // 0 = lunes
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => {
      const date = new Date(first + (week * 7 + day - offset) * DAY_MS).toISOString().slice(0, 10);
      return { date, inMonth: monthOf(date) === month };
    }),
  );
}

/**
 * Tareas agrupadas por su fecha límite. Las que no tienen fecha no aparecen.
 * @param {readonly Task[]} tasks
 * @returns {Map<string, Task[]>}
 */
export function tasksByDueDate(tasks) {
  /** @type {Map<string, Task[]>} */
  const byDate = new Map();
  for (const task of tasks) {
    if (task.dueDate === null) continue;
    byDate.set(task.dueDate, [...(byDate.get(task.dueDate) ?? []), task]);
  }
  return byDate;
}

/** Fecha de hoy en el calendario LOCAL del usuario (`AAAA-MM-DD`). @param {number} ms */
export function localDay(ms) {
  const date = new Date(ms);
  const two = (/** @type {number} */ n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/**
 * Duración larga y compacta, para tiempos de ciclo: «45 s», «12 min», «5 h 30 min», «3 d 4 h». `null` → «—».
 * @param {number | null} ms
 */
export function formatSpan(ms) {
  if (ms === null) return "—";
  const total = Math.max(0, Math.round(ms / 1000));
  if (total < 60) return `${total} s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`;
  const days = Math.floor(hours / 24);
  return hours % 24 === 0 ? `${days} d` : `${days} d ${hours % 24} h`;
}
