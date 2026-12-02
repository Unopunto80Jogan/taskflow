// Estado de la aplicación: única fuente de verdad. Sin DOM. Notifica a los suscriptores en cada cambio.
import { clearCompleted, createTask, isStatusFilter, removeTask, sanitizeTasks, toggleTask } from "../domain/tasks.js";

/** @typedef {import("../domain/tasks.js").Task} Task */
/** @typedef {import("../domain/tasks.js").StatusFilter} StatusFilter */
/** @typedef {import("../domain/tasks.js").Deps} Deps */
/** @typedef {import("../infra/storage.js").TaskStorage} TaskStorage */

/**
 * Estado completo de la aplicación. Se trata como inmutable: cada cambio crea un objeto nuevo.
 * @typedef {object} State
 * @property {readonly Task[]} tasks Todas las tareas (la más reciente primero).
 * @property {StatusFilter} status Filtro de estado activo.
 * @property {string | null} lastAddedId Id de la tarea recién creada (para animarla); `null` en otro caso.
 */

/** @typedef {(state: Readonly<State>) => void} Listener */

/**
 * Crea el almacén de estado.
 * @param {object} options
 * @param {TaskStorage} options.storage Persistencia.
 * @param {Deps} [options.deps] Dependencias inyectables (id y reloj) para tests.
 */
export function createStore({ storage, deps = {} }) {
  /** @type {Readonly<State>} */
  let state = { tasks: sanitizeTasks(storage.load()), status: "all", lastAddedId: null };
  /** @type {Set<Listener>} */
  const listeners = new Set();

  /**
   * Aplica un cambio parcial, persiste si cambiaron las tareas y avisa a los suscriptores.
   * @param {Partial<State>} patch
   */
  function setState(patch) {
    const previous = state;
    state = { ...state, ...patch };
    if (state.tasks !== previous.tasks) storage.save(state.tasks);
    for (const listener of listeners) listener(state);
  }

  return {
    /** @returns {Readonly<State>} */
    getState: () => state,

    /**
     * Se suscribe a los cambios. No se llama al suscriptor en el momento de registrarse.
     * @param {Listener} listener
     * @returns {() => void} Función para cancelar la suscripción.
     */
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /**
     * Añade una tarea al principio de la lista.
     * @param {unknown} title
     * @param {unknown} [priority]
     * @returns {Task} La tarea creada.
     * @throws {import("../domain/validation.js").ValidationError} Si el título no es válido (el estado no cambia).
     */
    addTask(title, priority) {
      const task = createTask(title, priority, deps);
      setState({ tasks: [task, ...state.tasks], lastAddedId: task.id });
      return task;
    },

    /** @param {string} id */
    toggleTask(id) {
      setState({ tasks: toggleTask(state.tasks, id), lastAddedId: null });
    },

    /** @param {string} id */
    removeTask(id) {
      setState({ tasks: removeTask(state.tasks, id), lastAddedId: null });
    },

    clearCompleted() {
      setState({ tasks: clearCompleted(state.tasks), lastAddedId: null });
    },

    /**
     * Cambia el filtro de estado. Un valor inválido se ignora.
     * @param {unknown} status
     */
    setStatus(status) {
      if (isStatusFilter(status)) setState({ status, lastAddedId: null });
    },
  };
}
