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

/**
 * Filtra las tareas por estado.
 * @param {readonly Task[]} tasks
 * @param {StatusFilter} filter `all`, `pending` o `completed`. Un valor desconocido equivale a `all`.
 * @returns {Task[]} Array nuevo; el original no se modifica.
 */
export function filterTasks(tasks, filter) {
  if (filter === "pending") return tasks.filter((task) => !task.completed);
  if (filter === "completed") return tasks.filter((task) => task.completed);
  return [...tasks];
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
