// Composición de la aplicación: conecta el estado, la vista y los eventos del usuario.
import { exportTasks } from "./domain/tasks.js";
import { ValidationError } from "./domain/validation.js";
import { createStorage } from "./infra/storage.js";
import { createStore } from "./state/store.js";
import { createView } from "./ui/view.js";

/**
 * Descarga un texto como archivo. El enlace es temporal y no interpreta el contenido como HTML.
 * @param {Document} doc
 * @param {string} filename
 * @param {string} contents
 */
function downloadJson(doc, filename, contents) {
  const view = doc.defaultView;
  if (!view) throw new Error("El documento no tiene ventana.");
  const url = view.URL.createObjectURL(new view.Blob([contents], { type: "application/json" }));
  const link = doc.createElement("a");
  link.href = url;
  link.download = filename;
  link.hidden = true;
  doc.body.append(link);
  link.click();
  link.remove();
  // La descarga arranca de forma asíncrona: revocar al instante deja el archivo vacío.
  view.setTimeout(() => view.URL.revokeObjectURL(url), 1000);
}

/**
 * Arranca TaskFlow sobre un documento. Todo es inyectable para poder probarlo con jsdom.
 * @param {object} [options]
 * @param {Document} [options.document] Por defecto, el documento del navegador.
 * @param {import("./infra/storage.js").TaskStorage} [options.storage] Por defecto, LocalStorage.
 * @param {import("./domain/tasks.js").Deps} [options.deps] Id y reloj inyectables.
 */
export function initApp({ document: doc = globalThis.document, storage = createStorage(), deps } = {}) {
  const store = createStore({ storage, deps });
  const view = createView(doc);
  const { form, list, clearButton, filterButtons, searchInput, priorityFilter, clearFiltersButton } = view.elements;

  // El estado manda: cada cambio vuelve a dibujar la pantalla.
  store.subscribe(view.render);
  view.render(store.getState());

  /** Id de la fila (<li>) a la que pertenece un elemento, o undefined. */
  const rowId = (/** @type {Element | null} */ element) => element?.closest("li")?.dataset.id;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const { title, priority } = view.readForm();
    try {
      store.addTask(title, priority);
      view.clearError();
      view.resetForm();
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error; // un fallo inesperado no se disfraza de error de formulario
      view.showError(error.message);
    }
  });

  // Delegación de eventos: un único listener por tipo atiende a todas las tareas, también a las futuras.
  list.addEventListener("change", (event) => {
    const target = /** @type {HTMLElement} */ (event.target);
    if (!target.matches(".task-check")) return;
    const id = rowId(target);
    if (!id) return;
    store.toggleTask(id);
    view.focusTask(id, ".task-check"); // la lista se redibuja: devolvemos el foco para no perder el sitio con el teclado
  });

  list.addEventListener("click", (event) => {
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
    store.removeTask(id);
    view.focusAfterRemove();
  });

  // El evento submit del editor sube hasta la lista (burbujea), así que también se delega.
  list.addEventListener("submit", (event) => {
    const target = /** @type {HTMLElement} */ (event.target);
    if (!target.matches(".task-edit-form")) return;
    event.preventDefault();
    const edit = view.readEditForm();
    if (!edit) return;
    try {
      store.saveEdit(edit.id, { title: edit.title, priority: edit.priority });
      view.focusTask(edit.id, ".task-edit");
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

  // Exporta todas las tareas guardadas, no solo las que deja ver el filtro.
  const exportButton = doc.querySelector("#export-json");
  if (!exportButton) throw new Error("Falta el elemento #export-json en la página.");
  exportButton.addEventListener("click", () => downloadJson(doc, "tasks.json", exportTasks(store.getState().tasks)));

  return { store, view };
}
