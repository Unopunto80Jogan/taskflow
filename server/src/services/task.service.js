// Capa de servicios: la lógica de negocio. No sabe nada de Express, HTTP, `req` ni `res`; solo recibe datos y
// devuelve datos (o lanza errores estándar de JavaScript). Por eso se prueba con tests unitarios sin levantar red.
//
// Persistencia SIMULADA en memoria (un array por instancia): los datos se pierden al reiniciar el proceso.
// La interfaz está pensada para cambiar el array por una base de datos sin tocar controladores ni rutas.
import { randomUUID } from "node:crypto";

/** Mensaje del error que se lanza cuando un recurso no existe. El middleware de errores lo traduce a HTTP 404. */
export const NOT_FOUND = "NOT_FOUND";

/**
 * @typedef {"low" | "medium" | "high"} Priority
 * @typedef {object} Task
 * @property {string} id
 * @property {string} title
 * @property {boolean} completed
 * @property {Priority} priority
 * @property {number} createdAt Milisegundos desde 1970.
 */

/**
 * Crea un servicio de tareas con su propio almacén. Las dependencias con efectos (ids y reloj) se inyectan
 * para que los tests sean deterministas.
 * @param {object} [deps]
 * @param {() => string} [deps.generateId]
 * @param {() => number} [deps.now]
 */
export function createTaskService({ generateId = randomUUID, now = Date.now } = {}) {
  /** @type {Task[]} La más reciente primero, igual que en la interfaz. */
  let tasks = [];

  /** Los métodos devuelven COPIAS: quien llama no puede alterar el almacén sin pasar por el servicio. @param {Task} task */
  const copy = (task) => ({ ...task });

  /** @param {string} id @returns {number} */
  const indexOf = (id) => {
    const index = tasks.findIndex((task) => task.id === id);
    if (index === -1) throw new Error(NOT_FOUND);
    return index;
  };

  return {
    /** @returns {Task[]} */
    obtenerTodas() {
      return tasks.map(copy);
    },

    /** @param {string} id @returns {Task} */
    obtenerPorId(id) {
      return copy(tasks[indexOf(id)]);
    },

    /**
     * Crea una tarea. Los datos ya vienen validados por la frontera de red.
     * @param {{ title: string, priority: Priority }} data
     * @returns {Task}
     */
    crearTarea({ title, priority }) {
      /** @type {Task} */
      const task = { id: generateId(), title, completed: false, priority, createdAt: now() };
      tasks = [task, ...tasks];
      return copy(task);
    },

    /**
     * Reemplazo total (PUT): sustituye todos los campos editables. `id` y `createdAt` no se pueden cambiar.
     * @param {string} id
     * @param {{ title: string, priority: Priority, completed: boolean }} data
     * @returns {Task}
     */
    reemplazarTarea(id, { title, priority, completed }) {
      const index = indexOf(id);
      const updated = { ...tasks[index], title, priority, completed };
      tasks = tasks.map((task, i) => (i === index ? updated : task));
      return copy(updated);
    },

    /**
     * Modificación parcial (PATCH): solo cambia los campos recibidos.
     * @param {string} id
     * @param {Partial<{ title: string, priority: Priority, completed: boolean }>} changes
     * @returns {Task}
     */
    actualizarTarea(id, changes) {
      const index = indexOf(id);
      const updated = { ...tasks[index], ...changes };
      tasks = tasks.map((task, i) => (i === index ? updated : task));
      return copy(updated);
    },

    /** @param {string} id */
    eliminarTarea(id) {
      const index = indexOf(id);
      tasks = tasks.filter((_, i) => i !== index);
    },

    /** Elimina todas las completadas. @returns {number} Cuántas se eliminaron. */
    eliminarCompletadas() {
      const before = tasks.length;
      tasks = tasks.filter((task) => !task.completed);
      return before - tasks.length;
    },
  };
}

/** Instancia compartida por la aplicación (el "array global en memoria" del enunciado). */
export const taskService = createTaskService();
