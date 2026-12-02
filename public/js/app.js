// Composición de la aplicación: conecta el estado, la vista y los eventos del usuario.
import { ValidationError } from "./domain/validation.js";
import { createStorage } from "./infra/storage.js";
import { createStore } from "./state/store.js";
import { createView } from "./ui/view.js";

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
  const { form, list, clearButton, filterButtons } = view.elements;

  // El estado manda: cada cambio vuelve a dibujar la pantalla.
  store.subscribe(view.render);
  view.render(store.getState());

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

  // Delegación de eventos: un único listener atiende a todas las tareas, también a las futuras.
  list.addEventListener("change", (event) => {
    const target = /** @type {HTMLElement} */ (event.target);
    if (!target.matches(".task-check")) return;
    const id = target.closest("li")?.dataset.id;
    if (!id) return;
    store.toggleTask(id);
    view.focusTask(id, ".task-check"); // la lista se redibuja: devolvemos el foco para no perder el sitio con el teclado
  });

  list.addEventListener("click", (event) => {
    const button = /** @type {HTMLElement} */ (event.target).closest(".task-delete");
    const id = button?.closest("li")?.dataset.id;
    if (!id) return;
    store.removeTask(id);
    view.focusAfterRemove();
  });

  for (const button of filterButtons) {
    button.addEventListener("click", () => store.setStatus(button.dataset.filter));
  }

  clearButton.addEventListener("click", () => store.clearCompleted());

  return { store, view };
}
