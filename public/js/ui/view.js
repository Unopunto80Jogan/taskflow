// Vista: lee y escribe el DOM. No contiene lógica de negocio ni toca LocalStorage.
import { filterTasks, getStats } from "../domain/tasks.js";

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
  /** @type {HTMLButtonElement} */ const clearButton = must(doc, "#clear-completed");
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

    must(node, ".task-delete").setAttribute("aria-label", `Eliminar: ${task.title}`);
    return node;
  }

  return {
    /** Elementos sobre los que la aplicación registra eventos. */
    elements: { form, list, clearButton, filterButtons },

    /**
     * Dibuja el estado completo: lista, filtros activos y estadísticas.
     * @param {Readonly<State>} state
     */
    render(state) {
      const visible = filterTasks(state.tasks, state.status);
      list.replaceChildren(...visible.map((task) => buildTaskElement(task, task.id === state.lastAddedId)));
      emptyState.hidden = visible.length > 0;

      for (const button of filterButtons) {
        const active = button.dataset.filter === state.status;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      }

      const stats = getStats(state.tasks);
      must(doc, "#stat-total").textContent = String(stats.total);
      must(doc, "#stat-pending").textContent = String(stats.pending);
      must(doc, "#stat-completed").textContent = String(stats.completed);
      must(doc, "#stat-progress").textContent = `${stats.progress}%`;
    },

    /** @returns {{ title: string, priority: string }} Valores actuales del formulario. */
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
  };
}
