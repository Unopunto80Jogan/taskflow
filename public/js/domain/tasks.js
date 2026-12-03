// Lógica pura de tareas en el CLIENTE: filtrado, búsqueda, estadísticas y saneado de datos externos.
// Las reglas de escritura (crear, completar, editar, borrar) viven en el servidor; aquí nada usa el DOM ni la red
// y NINGUNA función muta sus argumentos.
import { MAX_TITLE_LENGTH, isPriority } from "./validation.js";

/** @typedef {import("./validation.js").Priority} Priority */

/**
 * Una tarea.
 * @typedef {object} Task
 * @property {string} id Identificador único.
 * @property {string} title Texto de la tarea (1 a 120 caracteres, ya normalizado).
 * @property {boolean} completed `true` si está completada.
 * @property {Priority} priority Prioridad.
 * @property {number} createdAt Marca de tiempo de creación, en milisegundos.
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
 * @property {string} [query] Texto a buscar en el título.
 */

/** Criterios que no filtran nada. */
export const DEFAULT_CRITERIA = Object.freeze(/** @type {const} */ ({ status: "all", priority: "all", query: "" }));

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
 * Indica si el título de una tarea contiene TODAS las palabras de la búsqueda (sin importar el orden,
 * las mayúsculas ni las tildes). Una búsqueda vacía coincide con todo.
 * @param {Pick<Task, "title">} task
 * @param {string} query
 * @returns {boolean}
 */
export function matchesQuery(task, query) {
  const terms = normalizeSearchText(query).split(" ").filter(Boolean);
  if (terms.length === 0) return true;
  const title = normalizeSearchText(task.title);
  return terms.every((term) => title.includes(term));
}

/**
 * Filtra las tareas combinando estado, prioridad y búsqueda (todos los criterios se cumplen a la vez).
 * @param {readonly Task[]} tasks
 * @param {Criteria} [criteria]
 * @returns {Task[]} Array nuevo; el original no se modifica.
 */
export function filterTasks(tasks, criteria = {}) {
  const { status = "all", priority = "all", query = "" } = criteria;
  return tasks.filter((task) => {
    if (status === "pending" && task.completed) return false;
    if (status === "completed" && !task.completed) return false;
    if (priority !== "all" && task.priority !== priority) return false;
    return matchesQuery(task, query);
  });
}

/**
 * Indica si hay algún criterio de filtrado activo.
 * @param {Criteria} criteria
 * @returns {boolean}
 */
export function hasActiveCriteria(criteria) {
  return (criteria.status ?? "all") !== "all" || (criteria.priority ?? "all") !== "all" || normalizeSearchText(criteria.query) !== "";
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
    result.push({ id: item.id, title: item.title, completed: item.completed, priority: item.priority, createdAt: item.createdAt });
  }
  return result;
}
