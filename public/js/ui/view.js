// Vista: lee y escribe el DOM. No contiene lógica de negocio ni habla con la red.
import { filterTasks, getStats, hasActiveCriteria } from "../domain/tasks.js";

/** @typedef {import("../domain/tasks.js").Task} Task */
/** @typedef {import("../state/store.js").State} State */

const PRIORITY_LABEL = { low: "Baja", medium: "Media", high: "Alta" };
// Las clases de Tailwind se escriben COMPLETAS para que el compilador las detecte.
const PRIORITY_CLASS = { low: "text-green-600", medium: "text-amber-600", high: "text-red-600" };

/**
 * Busca un elemento obligatorio; falla con un mensaje claro si falta (por ejemplo, un id renombrado en el HTML).
 * @template {Element} T
 * @param {ParentNode} root
 * @param {string} selector
 * @returns {T}
 */
function must(root, selector) {
  const element = root.querySelector(selector);
  if (!element) throw new Error(`Falta el elemento ${selector} en la página.`);
  return /** @type {T} */ (element);
}

/**
 * Crea la vista sobre un documento (el real o uno de jsdom en los tests).
 * @param {Document} doc
 */
export function createView(doc) {
  /** @type {HTMLFormElement} */ const form = must(doc, "#task-form");
  /** @type {HTMLInputElement} */ const input = must(doc, "#task-input");
  /** @type {HTMLSelectElement} */ const prioritySelect = must(doc, "#task-priority");
  /** @type {HTMLElement} */ const formError = must(doc, "#form-error");
  /** @type {HTMLElement} */ const list = must(doc, "#task-list");
  /** @type {HTMLElement} */ const emptyState = must(doc, "#empty-state");
  /** @type {HTMLTemplateElement} */ const template = must(doc, "#task-template");
  /** @type {HTMLTemplateElement} */ const editTemplate = must(doc, "#task-edit-template");
  /** @type {HTMLButtonElement} */ const clearButton = must(doc, "#clear-completed");
  /** @type {HTMLInputElement} */ const searchInput = must(doc, "#search-input");
  /** @type {HTMLSelectElement} */ const priorityFilter = must(doc, "#filter-priority");
  /** @type {HTMLButtonElement} */ const clearFiltersButton = must(doc, "#clear-filters");
  /** @type {HTMLElement} */ const resultsCount = must(doc, "#results-count");
  /** @type {HTMLButtonElement} */ const submitButton = must(doc, "#task-submit");
  /** @type {HTMLElement} */ const networkStatus = must(doc, "#network-status");
  /** @type {HTMLElement} */ const networkStatusText = must(doc, "#network-status-text");
  /** @type {HTMLElement} */ const networkError = must(doc, "#network-error");
  /** @type {HTMLElement} */ const networkErrorMessage = must(doc, "#network-error-message");
  /** @type {HTMLElement} */ const retryWrapper = must(doc, "#retry-wrapper");
  /** @type {HTMLButtonElement} */ const retryButton = must(doc, "#retry-load");
  /** @type {HTMLButtonElement} */ const dismissErrorButton = must(doc, "#dismiss-error");
  const filterButtons = /** @type {HTMLButtonElement[]} */ ([...doc.querySelectorAll("[data-filter]")]);

  /**
   * Construye la fila de una tarea a partir de la plantilla.
   * @param {Task} task
   * @param {boolean} animate Si es la tarea recién creada.
   * @returns {HTMLElement}
   */
  function buildTaskElement(task, animate) {
    const node = /** @type {HTMLElement} */ (must(template.content, ".task").cloneNode(true));
    node.dataset.id = task.id;
    node.dataset.priority = task.priority;
    if (animate) node.classList.add("animate-task-in");

    /** @type {HTMLInputElement} */ const checkbox = must(node, ".task-check");
    checkbox.checked = task.completed;
    checkbox.setAttribute("aria-label", `Completar: ${task.title}`);

    const title = must(node, ".task-title");
    title.textContent = task.title; // textContent: el texto del usuario nunca se interpreta como HTML (XSS)
    if (task.completed) title.classList.add("line-through", "text-slate-400");

    const priority = must(node, ".task-priority");
    priority.textContent = PRIORITY_LABEL[task.priority];
    priority.classList.add(PRIORITY_CLASS[task.priority]);

    must(node, ".task-edit").setAttribute("aria-label", `Editar: ${task.title}`);
    must(node, ".task-delete").setAttribute("aria-label", `Eliminar: ${task.title}`);
    return node;
  }

  /**
   * Construye la fila en modo edición.
   * @param {Task} task
   * @returns {HTMLElement}
   */
  function buildEditElement(task) {
    const node = /** @type {HTMLElement} */ (must(editTemplate.content, ".task-editing").cloneNode(true));
    node.dataset.id = task.id;
    /** @type {HTMLInputElement} */ const titleInput = must(node, ".edit-title");
    titleInput.value = task.title; // .value (no HTML): seguro frente a XSS
    /** @type {HTMLSelectElement} */ const prioritySelectEdit = must(node, ".edit-priority");
    prioritySelectEdit.value = task.priority;
    return node;
  }

  /**
   * Mensaje de la lista vacía, distinto según el motivo.
   * @param {number} total Tareas totales.
   * @param {boolean} filtered Si hay filtros activos.
   */
  const emptyMessage = (total, filtered) =>
    total === 0 ? "Aún no tienes tareas. Añade la primera arriba." : filtered ? "Ninguna tarea coincide con los filtros." : "No hay tareas que mostrar.";

  return {
    /** Elementos sobre los que la aplicación registra eventos. */
    elements: { form, list, clearButton, filterButtons, searchInput, priorityFilter, clearFiltersButton, retryButton, dismissErrorButton },

    /**
     * Dibuja el estado completo: estado de la red, lista, filtros, contador y estadísticas.
     * @param {Readonly<State>} state
     */
    render(state) {
      const visible = filterTasks(state.tasks, state.criteria);
      list.replaceChildren(
        ...visible.map((task) => (task.id === state.editingId ? buildEditElement(task) : buildTaskElement(task, task.id === state.lastAddedId)))
      );

      // Tres estados de red: cargando (indicador), éxito (la lista) y error (alerta con reintento si procede).
      const loading = state.status === "loading";
      networkStatus.hidden = !(loading || state.busy);
      networkStatusText.textContent = loading ? "Cargando tareas…" : "Guardando cambios…";
      list.setAttribute("aria-busy", String(loading || state.busy));
      networkError.hidden = state.error === null;
      networkErrorMessage.textContent = state.error?.message ?? ""; // textContent: el mensaje nunca se interpreta como HTML
      retryWrapper.hidden = !state.error?.retryable;
      submitButton.disabled = state.busy; // evita enviar dos veces el formulario mientras se espera al servidor

      const filtered = hasActiveCriteria(state.criteria);
      // El mensaje de lista vacía solo tiene sentido cuando ya sabemos que NO hay tareas (no mientras carga ni si falló).
      emptyState.hidden = visible.length > 0 || state.status !== "ready";
      emptyState.textContent = emptyMessage(state.tasks.length, filtered);
      resultsCount.textContent = state.tasks.length === 0 ? "" : `Mostrando ${visible.length} de ${state.tasks.length} ${state.tasks.length === 1 ? "tarea" : "tareas"}`;
      clearFiltersButton.hidden = !filtered;

      // Se sincronizan los controles solo si difieren, para no mover el cursor mientras se escribe.
      if (searchInput.value !== state.criteria.query) searchInput.value = state.criteria.query;
      if (priorityFilter.value !== state.criteria.priority) priorityFilter.value = state.criteria.priority;

      for (const button of filterButtons) {
        const active = button.dataset.filter === state.criteria.status;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      }

      const stats = getStats(state.tasks);
      must(doc, "#stat-total").textContent = String(stats.total);
      must(doc, "#stat-pending").textContent = String(stats.pending);
      must(doc, "#stat-completed").textContent = String(stats.completed);
      must(doc, "#stat-progress").textContent = `${stats.progress}%`;
    },

    /** @returns {{ title: string, priority: string }} Valores actuales del formulario de alta. */
    readForm: () => ({ title: input.value, priority: prioritySelect.value }),

    /** @param {string} message */
    showError(message) {
      formError.textContent = message;
      formError.hidden = false;
      input.setAttribute("aria-invalid", "true");
      input.focus();
    },

    clearError() {
      formError.hidden = true;
      input.removeAttribute("aria-invalid");
    },

    resetForm() {
      form.reset();
      input.focus();
    },

    /**
     * Lee el formulario de edición abierto.
     * @returns {{ id: string, title: string, priority: string } | null} `null` si no hay ninguna fila en edición.
     */
    readEditForm() {
      const row = /** @type {HTMLElement | null} */ (list.querySelector(".task-editing"));
      if (!row) return null;
      return {
        id: row.dataset.id ?? "",
        title: /** @type {HTMLInputElement} */ (must(row, ".edit-title")).value,
        priority: /** @type {HTMLSelectElement} */ (must(row, ".edit-priority")).value,
      };
    },

    /** @param {string} message Error de validación mostrado dentro del editor abierto. */
    showEditError(message) {
      const row = list.querySelector(".task-editing");
      if (!row) return;
      /** @type {HTMLInputElement} */ const titleInput = must(row, ".edit-title");
      const error = must(row, ".edit-error");
      error.textContent = message;
      error.removeAttribute("hidden");
      titleInput.setAttribute("aria-invalid", "true");
      titleInput.focus();
    },

    /** Foco (y selección del texto) en el campo de título del editor abierto. */
    focusEditTitle() {
      /** @type {HTMLInputElement | null} */ const titleInput = list.querySelector(".task-editing .edit-title");
      titleInput?.focus();
      titleInput?.select();
    },

    /**
     * Devuelve el foco a un elemento de una tarea tras redibujar la lista (accesibilidad con teclado).
     * Si la tarea ya no está visible no hace nada.
     * @param {string} id
     * @param {string} selector Selector dentro de la fila (por ejemplo `.task-check`).
     */
    focusTask(id, selector) {
      const row = [...list.children].find((child) => /** @type {HTMLElement} */ (child).dataset.id === id);
      /** @type {HTMLElement | null | undefined} */ (row?.querySelector(selector))?.focus();
    },

    /** Foco al primer botón Eliminar visible o, si no hay ninguno, al campo de texto. */
    focusAfterRemove() {
      /** @type {HTMLElement | null} */ const next = list.querySelector(".task-delete");
      (next ?? input).focus();
    },

    focusSearch() {
      searchInput.focus();
    },
  };
}
