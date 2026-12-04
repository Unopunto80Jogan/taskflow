// Estado de la aplicación: única fuente de verdad. Sin DOM. Notifica a los suscriptores en cada cambio.
// La verdad de los DATOS está en el servidor: cada operación espera su confirmación antes de cambiar el estado
// (actualización "pesimista"). Mientras tanto la interfaz muestra `busy`; si falla, conserva lo que había y muestra `error`.
import { DEFAULT_CRITERIA, isStatusFilter, isTask, sanitizeTasks } from "../domain/tasks.js";
import { MAX_TITLE_LENGTH, ValidationError, isPriority, isStatus, normalizePriority, validateTaskFields, validateTitle } from "../domain/validation.js";
import { ApiError } from "../api/client.js";

/** @typedef {import("../domain/tasks.js").Task} Task */
/** @typedef {import("../domain/tasks.js").StatusFilter} StatusFilter */
/** @typedef {import("../domain/tasks.js").PriorityFilter} PriorityFilter */
/** @typedef {import("../api/client.js").ApiClient} ApiClient */

/**
 * Criterios de filtrado activos.
 * @typedef {object} ActiveCriteria
 * @property {StatusFilter} status
 * @property {PriorityFilter} priority
 * @property {string} query
 * @property {string} label Etiqueta exacta o `all`.
 */

/**
 * Error de red que se muestra al usuario.
 * @typedef {object} NetworkError
 * @property {string} message Texto apto para enseñar.
 * @property {boolean} retryable Si tiene sentido ofrecer "Reintentar".
 */

/**
 * Estado completo de la aplicación. Se trata como inmutable: cada cambio crea un objeto nuevo.
 * @typedef {object} State
 * @property {readonly Task[]} tasks Todas las tareas (la más reciente primero), tal como las confirmó el servidor.
 * @property {"idle" | "loading" | "ready" | "error"} status Carga inicial: idle (sin pedir), loading, ready o error.
 * @property {boolean} busy Hay operaciones de escritura en curso.
 * @property {NetworkError | null} error Último fallo de red, o `null`.
 * @property {ActiveCriteria} criteria Filtros activos (se aplican todos a la vez).
 * @property {string | null} editingId Id de la tarea que se está editando, o `null`.
 * @property {string | null} lastAddedId Id de la tarea recién creada (para animarla); `null` en otro caso.
 * @property {"list" | "board" | "calendar"} view Cómo se muestran las tareas: lista, tablero (por estado) o calendario.
 * @property {number} monthOffset Meses de diferencia entre el mes del calendario y el actual (0 = el mes actual).
 * @property {string | null} notice Aviso de éxito para el usuario (por ejemplo, «Importadas 3 tareas»), o `null`.
 */

/** @typedef {(state: Readonly<State>) => void} Listener */

/**
 * Crea el almacén de estado.
 * @param {object} options
 * @param {ApiClient} options.api Cliente de la API.
 */
export function createStore({ api }) {
  /** @type {Readonly<State>} */
  let state = {
    tasks: [],
    status: "idle",
    busy: false,
    error: null,
    criteria: { ...DEFAULT_CRITERIA },
    editingId: null,
    lastAddedId: null,
    view: "list",
    monthOffset: 0,
    notice: null,
  };
  /** @type {Set<Listener>} */
  const listeners = new Set();

  /** @param {Partial<State>} patch */
  function setState(patch) {
    state = { ...state, ...patch };
    for (const listener of listeners) {
      // Un suscriptor roto (por ejemplo, un fallo al dibujar) no puede romper el almacén: si la excepción subiera,
      // el contador de operaciones en curso quedaría atascado y el resto de suscriptores no se enteraría del cambio.
      try {
        listener(state);
      } catch (error) {
        console.error("Error en un suscriptor del estado:", error);
      }
    }
  }

  /**
   * Cambia un criterio. Cualquier cambio de criterios cancela la edición abierta (la fila podría desaparecer).
   * @param {Partial<ActiveCriteria>} change
   */
  function setCriteria(change) {
    setState({ criteria: { ...state.criteria, ...change }, editingId: null, lastAddedId: null });
  }

  // --- Operaciones de escritura EN SERIE ---------------------------------------------------------
  // Dos clics rápidos no deben cruzarse en la red: cada operación espera a que termine la anterior.
  let chain = Promise.resolve();
  let pending = 0;

  /**
   * @template T
   * @param {() => Promise<T>} operation
   * @returns {Promise<T>}
   */
  function enqueue(operation) {
    pending += 1;
    setState({ busy: true });
    const run = chain.then(operation);
    // La cadena sigue aunque una operación falle (el fallo ya lo gestiona quien la encoló).
    chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run.finally(() => {
      pending -= 1;
      if (pending === 0) setState({ busy: false });
    });
  }

  /** Convierte cualquier fallo en el error que se muestra. @param {unknown} error @returns {NetworkError} */
  function toNetworkError(error) {
    if (error instanceof ApiError) {
      // Un 400 trae el motivo exacto en `details`: es más útil que el mensaje genérico.
      const reason = error.status === 400 ? error.details[0]?.message : undefined;
      return { message: reason ? `${error.message} ${reason}` : error.message, retryable: error.retryable };
    }
    // Un fallo inesperado (un bug) no se disfraza de problema de red, pero tampoco rompe la interfaz.
    return { message: "Ha ocurrido un error inesperado. Recarga la página e inténtalo de nuevo.", retryable: false };
  }

  /**
   * Valida lo que devuelve el servidor: la red también es entrada no fiable.
   * @param {unknown} data
   * @returns {Task}
   */
  function asTask(data) {
    if (!isTask(data)) throw new ApiError("El servidor ha enviado una tarea con un formato que no se entiende.", { status: 200, code: "INVALID_RESPONSE" });
    return data;
  }

  /**
   * Ejecuta una operación de escritura: pone `error` a null al empezar y, si falla, lo guarda en el estado.
   * Devuelve `true` si salió bien. Un 404 significa que la tarea ya no existe (otra pestaña, otro cliente): se recarga la lista.
   * @param {() => Promise<Partial<State>>} operation Devuelve el cambio de estado a aplicar si sale bien.
   * @returns {Promise<boolean>}
   */
  function mutate(operation) {
    return enqueue(async () => {
      setState({ error: null });
      try {
        setState({ ...(await operation()), notice: null });
        return true;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          setState({ error: { message: "Esa tarea ya no existe. Se ha actualizado la lista.", retryable: false }, editingId: null });
          await refresh();
          return false;
        }
        setState({ error: toNetworkError(error) });
        // Un 409 (p. ej. el cronómetro ya estaba en marcha desde otra pestaña) indica que lo que vemos está desfasado.
        if (error instanceof ApiError && error.status === 409) await refresh();
        return false;
      }
    });
  }

  /** Vuelve a pedir la lista sin mostrar el estado de carga (se usa para resincronizar). */
  async function refresh() {
    try {
      setState({ tasks: sanitizeTasks(await api.listTasks()) });
    } catch (error) {
      setState({ error: toNetworkError(error) });
    }
  }

  /** @param {Task} updated @returns {readonly Task[]} */
  const replaceTask = (updated) => state.tasks.map((task) => (task.id === updated.id ? updated : task));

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

    /** Resuelve cuando no queda ninguna operación de escritura en curso (útil en tests y para ordenar el foco). */
    async idle() {
      let current;
      do {
        current = chain;
        await current;
      } while (current !== chain);
    },

    /**
     * Carga inicial (o reintento): muestra el estado de carga y, según el resultado, `ready` o `error`.
     * @returns {Promise<boolean>}
     */
    async load() {
      setState({ status: "loading", error: null });
      try {
        setState({ tasks: sanitizeTasks(await api.listTasks()), status: "ready" });
        return true;
      } catch (error) {
        setState({ status: "error", error: toNetworkError(error) });
        return false;
      }
    },

    /** Cierra el aviso de error. */
    dismissError() {
      if (state.error) setState({ error: null });
    },

    /**
     * Añade una tarea (la crea el servidor y se pone la primera de la lista).
     * @param {unknown} title
     * @param {unknown} [priority]
     * @param {import("../domain/validation.js").TaskFieldsInput} [fields] Campos opcionales tipo Planner (notas, fechas, etiquetas...).
     * @returns {Promise<boolean>} `true` si se creó.
     * @throws {ValidationError} Si el título o algún campo no es válido: se avisa SIN llamar a la red y el estado no cambia.
     */
    addTask(title, priority, fields) {
      const checked = validateTitle(title);
      if (!checked.ok) throw new ValidationError(checked.error);
      /** @type {Record<string, unknown>} */
      const body = { title: checked.value, priority: normalizePriority(priority) };
      if (fields) {
        const extra = validateTaskFields(fields);
        if (!extra.ok) throw new ValidationError(extra.error);
        Object.assign(body, extra.value);
      }
      return mutate(async () => {
        const task = asTask(await api.createTask(body));
        return { tasks: [task, ...state.tasks.filter((t) => t.id !== task.id)], lastAddedId: task.id };
      });
    },

    /** @param {string} id @returns {Promise<boolean>} */
    toggleTask(id) {
      const current = state.tasks.find((task) => task.id === id);
      if (!current) return Promise.resolve(false);
      return mutate(async () => ({ tasks: replaceTask(asTask(await api.updateTask(id, { completed: !current.completed }))), lastAddedId: null }));
    },

    /**
     * Cambia el estado (por hacer / en curso / hecha) de una tarea. Un estado inválido se ignora.
     * @param {string} id @param {unknown} status @returns {Promise<boolean>}
     */
    setTaskStatus(id, status) {
      if (!isStatus(status) || !state.tasks.some((task) => task.id === id)) return Promise.resolve(false);
      return mutate(async () => ({ tasks: replaceTask(asTask(await api.updateTask(id, { status }))), lastAddedId: null }));
    },

    /** @param {string} id @returns {Promise<boolean>} */
    startTimer(id) {
      return mutate(async () => ({ tasks: replaceTask(asTask(await api.startTimer(id))), lastAddedId: null }));
    },

    /** @param {string} id @returns {Promise<boolean>} */
    stopTimer(id) {
      return mutate(async () => ({ tasks: replaceTask(asTask(await api.stopTimer(id))), lastAddedId: null }));
    },

    /**
     * Marca o desmarca una subtarea.
     * @param {string} id Tarea. @param {string} itemId Subtarea.
     * @returns {Promise<boolean>}
     */
    toggleChecklistItem(id, itemId) {
      const current = state.tasks.find((task) => task.id === id);
      if (!current || !current.checklist.some((item) => item.id === itemId)) return Promise.resolve(false);
      const checklist = current.checklist.map((item) => (item.id === itemId ? { ...item, done: !item.done } : item));
      return mutate(async () => ({ tasks: replaceTask(asTask(await api.updateTask(id, { checklist }))), lastAddedId: null }));
    },

    /**
     * Importa tareas de un archivo ya leído (JSON o CSV) y recarga la lista.
     * @param {{ mode: "merge" | "replace", format: "json" | "csv", data: unknown }} payload
     * @returns {Promise<boolean>}
     */
    importTasks(payload) {
      return enqueue(async () => {
        setState({ error: null, notice: null });
        try {
          const result = await api.importTasks(payload);
          const tasks = sanitizeTasks(await api.listTasks());
          const noun = result.imported === 1 ? "tarea" : "tareas";
          setState({ tasks, editingId: null, lastAddedId: null, notice: `Se han importado ${result.imported} ${noun}.` });
          return true;
        } catch (error) {
          setState({ error: toNetworkError(error) });
          return false;
        }
      });
    },

    /**
     * Cambia la forma de ver las tareas. Un valor inválido se ignora. Al salir de la lista se cierra la edición abierta.
     * @param {unknown} view
     */
    setView(view) {
      if (view !== "list" && view !== "board" && view !== "calendar") return;
      setState({ view, editingId: view === "list" ? state.editingId : null, lastAddedId: null });
    },

    /** Mueve el calendario `delta` meses (negativo = hacia atrás). @param {number} delta */
    shiftMonth(delta) {
      if (Number.isInteger(delta) && delta !== 0) setState({ monthOffset: state.monthOffset + delta });
    },

    /** Vuelve el calendario al mes actual. */
    resetMonth() {
      if (state.monthOffset !== 0) setState({ monthOffset: 0 });
    },

    /**
     * Abre una tarea en el editor de la lista (desde el tablero o el calendario). Si no existe no hace nada.
     * @param {string} id
     */
    openForEdit(id) {
      if (state.tasks.some((task) => task.id === id)) setState({ view: "list", editingId: id, lastAddedId: null });
    },

    /** Cierra el aviso de éxito. */
    dismissNotice() {
      if (state.notice) setState({ notice: null });
    },

    /** @param {string} id @returns {Promise<boolean>} */
    removeTask(id) {
      return mutate(async () => {
        await api.deleteTask(id);
        return { tasks: state.tasks.filter((task) => task.id !== id), editingId: state.editingId === id ? null : state.editingId, lastAddedId: null };
      });
    },

    /** @returns {Promise<boolean>} */
    clearCompleted() {
      return mutate(async () => {
        await api.clearCompleted();
        const tasks = state.tasks.filter((task) => !task.completed);
        const stillEditing = state.editingId !== null && tasks.some((task) => task.id === state.editingId);
        return { tasks, editingId: stillEditing ? state.editingId : null, lastAddedId: null };
      });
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
     * @param {{ title?: unknown, priority?: unknown, fields?: import("../domain/validation.js").TaskFieldsInput }} changes
     * @returns {Promise<boolean>}
     * @throws {ValidationError} Si no son válidos: no se llama a la red y el editor sigue abierto.
     */
    saveEdit(id, changes) {
      /** @type {Record<string, unknown>} */
      const body = {};
      if ("title" in changes) {
        const checked = validateTitle(changes.title);
        if (!checked.ok) throw new ValidationError(checked.error);
        body.title = checked.value;
      }
      if ("priority" in changes) {
        if (!isPriority(changes.priority)) throw new ValidationError("La prioridad no es válida.");
        body.priority = changes.priority;
      }
      if (changes.fields) {
        const extra = validateTaskFields(changes.fields);
        if (!extra.ok) throw new ValidationError(extra.error);
        Object.assign(body, extra.value);
      }
      return mutate(async () => ({ tasks: replaceTask(asTask(await api.updateTask(id, body))), editingId: null, lastAddedId: null }));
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

    /**
     * Filtra por etiqueta (`all` para quitar el filtro).
     * @param {unknown} label
     */
    setLabelFilter(label) {
      if (typeof label === "string" && label !== "") setCriteria({ label });
    },

    /** Quita todos los filtros. */
    clearFilters() {
      setCriteria({ ...DEFAULT_CRITERIA });
    },
  };
}
