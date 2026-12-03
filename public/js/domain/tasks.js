// Lógica pura de tareas: no usa el DOM ni LocalStorage y NINGUNA función muta sus argumentos.
import { DEFAULT_PRIORITY, MAX_TITLE_LENGTH, ValidationError, isPriority, normalizePriority, validateTitle } from "./validation.js";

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

/**
 * Dependencias inyectables para que la creación sea determinista en los tests.
 * @typedef {object} Deps
 * @property {() => string} [generateId] Generador de identificadores.
 * @property {() => number} [now] Reloj, en milisegundos.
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

/** @returns {string} Un identificador único. */
function defaultId() {
  return globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/**
 * Crea una tarea nueva.
 * @param {unknown} title Título introducido (se normaliza y valida).
 * @param {unknown} [priority] Prioridad; si no es válida se usa la prioridad por defecto.
 * @param {Deps} [deps] Dependencias inyectables (solo para tests).
 * @returns {Task}
 * @throws {ValidationError} Si el título está vacío o supera la longitud máxima.
 */
export function createTask(title, priority = DEFAULT_PRIORITY, deps = {}) {
  const result = validateTitle(title);
  if (!result.ok) throw new ValidationError(result.error);
  const { generateId = defaultId, now = Date.now } = deps;
  return {
    id: generateId(),
    title: result.value,
    completed: false,
    priority: normalizePriority(priority),
    createdAt: now(),
  };
}

/**
 * Invierte el estado completado de una tarea. Si el id no existe, devuelve una copia sin cambios.
 * @param {readonly Task[]} tasks
 * @param {string} id
 * @returns {Task[]} Array nuevo; el original no se modifica.
 */
export function toggleTask(tasks, id) {
  return tasks.map((task) => (task.id === id ? { ...task, completed: !task.completed } : task));
}

/**
 * Elimina una tarea. Si el id no existe, devuelve una copia sin cambios.
 * @param {readonly Task[]} tasks
 * @param {string} id
 * @returns {Task[]} Array nuevo; el original no se modifica.
 */
export function removeTask(tasks, id) {
  return tasks.filter((task) => task.id !== id);
}

/**
 * Elimina todas las tareas completadas.
 * @param {readonly Task[]} tasks
 * @returns {Task[]} Array nuevo; el original no se modifica.
 */
export function clearCompleted(tasks) {
  return tasks.filter((task) => !task.completed);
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
 * Edita el título y/o la prioridad de una tarea. Si el id no existe, devuelve una copia sin cambios.
 * @param {readonly Task[]} tasks
 * @param {string} id
 * @param {{ title?: unknown, priority?: unknown }} changes Solo se aplican las propiedades presentes.
 * @returns {Task[]} Array nuevo; el original no se modifica.
 * @throws {ValidationError} Si el título nuevo no es válido o la prioridad no existe (no se cambia nada).
 */
export function updateTask(tasks, id, changes) {
  /** @type {string | undefined} */
  let title;
  if ("title" in changes) {
    const result = validateTitle(changes.title);
    if (!result.ok) throw new ValidationError(result.error);
    title = result.value;
  }
  if ("priority" in changes && !isPriority(changes.priority)) throw new ValidationError("La prioridad no es válida.");
  const priority = "priority" in changes ? /** @type {Priority} */ (changes.priority) : undefined;

  return tasks.map((task) => (task.id === id ? { ...task, title: title ?? task.title, priority: priority ?? task.priority } : task));
}

/**
 * Calcula las estadísticas del panel lateral.
 * @param {readonly Task[]} tasks
 * @returns {Stats}
 * @example
 * getStats([
 *   { id: "1", title: "tarea", completed: true, priority: "medium", createdAt: 1 },
 *   { id: "2", title: "tarea", completed: false, priority: "medium", createdAt: 1 },
 * ]);
 * // { total: 2, completed: 1, pending: 1, progress: 50 }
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
 * Serializa una lista de tareas a JSON (indentado con 2 espacios) para descargarla.
 * Solo incluye los campos del modelo: las propiedades ajenas no salen en el archivo.
 * @param {readonly Task[]} tasks
 * @returns {string}
 */
export function exportTasks(tasks) {
  const snapshot = tasks.map((task) => ({
    id: task.id,
    title: task.title,
    completed: task.completed,
    priority: task.priority,
    createdAt: task.createdAt,
  }));
  return JSON.stringify(snapshot, null, 2);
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
