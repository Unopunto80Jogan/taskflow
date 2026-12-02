// Estado de la aplicación: única fuente de verdad. Sin DOM. Notifica a los suscriptores en cada cambio.
import {
  DEFAULT_CRITERIA,
  clearCompleted,
  createTask,
  isStatusFilter,
  removeTask,
  sanitizeTasks,
  toggleTask,
  updateTask,
} from "../domain/tasks.js";
import { MAX_TITLE_LENGTH, isPriority } from "../domain/validation.js";

/** @typedef {import("../domain/tasks.js").Task} Task */
/** @typedef {import("../domain/tasks.js").StatusFilter} StatusFilter */
/** @typedef {import("../domain/tasks.js").PriorityFilter} PriorityFilter */
/** @typedef {import("../domain/tasks.js").Deps} Deps */
/** @typedef {import("../infra/storage.js").TaskStorage} TaskStorage */

/**
 * Criterios de filtrado activos.
 * @typedef {object} ActiveCriteria
 * @property {StatusFilter} status
 * @property {PriorityFilter} priority
 * @property {string} query
 */

/**
 * Estado completo de la aplicación. Se trata como inmutable: cada cambio crea un objeto nuevo.
 * @typedef {object} State
 * @property {readonly Task[]} tasks Todas las tareas (la más reciente primero).
 * @property {ActiveCriteria} criteria Filtros activos (se aplican todos a la vez).
 * @property {string | null} editingId Id de la tarea que se está editando, o `null`.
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
  let state = { tasks: sanitizeTasks(storage.load()), criteria: { ...DEFAULT_CRITERIA }, editingId: null, lastAddedId: null };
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

  /**
   * Cambia un criterio. Cualquier cambio de criterios cancela la edición abierta (la fila podría desaparecer).
   * @param {Partial<ActiveCriteria>} change
   */
  function setCriteria(change) {
    setState({ criteria: { ...state.criteria, ...change }, editingId: null, lastAddedId: null });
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
      setState({ tasks: removeTask(state.tasks, id), editingId: state.editingId === id ? null : state.editingId, lastAddedId: null });
    },

    clearCompleted() {
      const tasks = clearCompleted(state.tasks);
      const stillEditing = state.editingId !== null && tasks.some((task) => task.id === state.editingId);
      setState({ tasks, editingId: stillEditing ? state.editingId : null, lastAddedId: null });
    },

    /**
     * Abre la edición de una tarea. Si el id no existe no hace nada.
     * @param {string} id
     */
    startEdit(id) {
      if (state.tasks.some((task) => task.id === id)) setState({ editingId: id, lastAddedId: null });
    },

    cancelEdit() {
      if (state.editingId !== null) setState({ editingId: null });
    },

    /**
     * Guarda los cambios de la tarea en edición y cierra el editor.
     * @param {string} id
     * @param {{ title?: unknown, priority?: unknown }} changes
     * @throws {import("../domain/validation.js").ValidationError} Si no son válidos: el estado no cambia y el editor sigue abierto.
     */
    saveEdit(id, changes) {
      setState({ tasks: updateTask(state.tasks, id, changes), editingId: null, lastAddedId: null });
    },

    /**
     * Cambia el filtro de estado. Un valor inválido se ignora.
     * @param {unknown} status
     */
    setStatus(status) {
      if (isStatusFilter(status)) setCriteria({ status });
    },

    /**
     * Cambia el filtro de prioridad (`all` o una prioridad). Un valor inválido se ignora.
     * @param {unknown} priority
     */
    setPriorityFilter(priority) {
      if (priority === "all" || isPriority(priority)) setCriteria({ priority });
    },

    /**
     * Cambia el texto de búsqueda (se limita a la longitud máxima de un título). Lo que no es texto se ignora.
     * @param {unknown} query
     */
    setQuery(query) {
      if (typeof query === "string") setCriteria({ query: query.slice(0, MAX_TITLE_LENGTH) });
    },

    /** Quita todos los filtros. */
    clearFilters() {
      setCriteria({ ...DEFAULT_CRITERIA });
    },
  };
}
