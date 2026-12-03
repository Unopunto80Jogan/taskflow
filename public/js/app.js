// Composición de la aplicación: conecta el estado, la vista y los eventos del usuario.
import { createApiClient } from "./api/client.js";
import { ValidationError } from "./domain/validation.js";
import { createStore } from "./state/store.js";
import { createView } from "./ui/view.js";

/**
 * Arranca TaskFlow sobre un documento. Todo es inyectable para poder probarlo con jsdom y sin red real.
 * @param {object} [options]
 * @param {Document} [options.document] Por defecto, el documento del navegador.
 * @param {import("./api/client.js").ApiClient} [options.api] Cliente de la API; por defecto, el que apunta a `/api/v1`.
 * @returns {{ store: ReturnType<typeof createStore>, view: ReturnType<typeof createView>, ready: Promise<boolean> }}
 * `ready` se resuelve cuando termina la carga inicial (con `true` si salió bien).
 */
export function initApp({ document: doc = globalThis.document, api = createApiClient() } = {}) {
  const store = createStore({ api });
  const view = createView(doc);
  const { form, list, clearButton, filterButtons, searchInput, priorityFilter, clearFiltersButton, retryButton, dismissErrorButton } = view.elements;

  // El estado manda: cada cambio vuelve a dibujar la pantalla.
  store.subscribe(view.render);
  view.render(store.getState());

  /** Id de la fila (<li>) a la que pertenece un elemento, o undefined. */
  const rowId = (/** @type {Element | null} */ element) => element?.closest("li")?.dataset.id;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (store.getState().busy) return; // defensa en profundidad: el botón ya está desactivado, pero un envío programático podría saltárselo
    const { title, priority } = view.readForm();
    try {
      // La validación del título se hace aquí, sin red; el servidor vuelve a validar (nunca se confía en el cliente).
      if (await store.addTask(title, priority)) {
        view.clearError();
        view.resetForm();
      }
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error; // un fallo inesperado no se disfraza de error de formulario
      view.showError(error.message);
    }
  });

  // Delegación de eventos: un único listener por tipo atiende a todas las tareas, también a las futuras.
  list.addEventListener("change", async (event) => {
    const target = /** @type {HTMLElement} */ (event.target);
    if (!target.matches(".task-check")) return;
    const id = rowId(target);
    if (!id) return;
    await store.toggleTask(id);
    view.focusTask(id, ".task-check"); // la lista se redibuja: devolvemos el foco para no perder el sitio con el teclado
  });

  list.addEventListener("click", async (event) => {
    const target = /** @type {HTMLElement} */ (event.target);

    const editButton = target.closest(".task-edit");
    if (editButton) {
      const id = rowId(editButton);
      if (!id) return;
      store.startEdit(id);
      view.focusEditTitle();
      return;
    }

    if (target.closest(".edit-cancel")) {
      const id = rowId(target);
      store.cancelEdit();
      if (id) view.focusTask(id, ".task-edit");
      return;
    }

    const deleteButton = target.closest(".task-delete");
    const id = rowId(deleteButton);
    if (!id) return;
    await store.removeTask(id);
    view.focusAfterRemove();
  });

  // El evento submit del editor sube hasta la lista (burbujea), así que también se delega.
  list.addEventListener("submit", async (event) => {
    const target = /** @type {HTMLElement} */ (event.target);
    if (!target.matches(".task-edit-form")) return;
    event.preventDefault();
    const edit = view.readEditForm();
    if (!edit) return;
    try {
      if (await store.saveEdit(edit.id, { title: edit.title, priority: edit.priority })) view.focusTask(edit.id, ".task-edit");
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      view.showEditError(error.message);
    }
  });

  // Escape cancela la edición (atajo de teclado habitual).
  list.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const target = /** @type {HTMLElement} */ (event.target);
    if (!target.closest(".task-edit-form")) return;
    const id = rowId(target);
    store.cancelEdit();
    if (id) view.focusTask(id, ".task-edit");
  });

  for (const button of filterButtons) {
    button.addEventListener("click", () => store.setStatus(button.dataset.filter));
  }

  searchInput.addEventListener("input", () => store.setQuery(searchInput.value));
  priorityFilter.addEventListener("change", () => store.setPriorityFilter(priorityFilter.value));
  clearFiltersButton.addEventListener("click", () => {
    store.clearFilters();
    view.focusSearch();
  });

  clearButton.addEventListener("click", () => store.clearCompleted());
  retryButton.addEventListener("click", () => store.load());
  dismissErrorButton.addEventListener("click", () => store.dismissError());

  // Carga inicial: pide las tareas al servidor.
  const ready = store.load();

  return { store, view, ready };
}
