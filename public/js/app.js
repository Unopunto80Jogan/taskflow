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
 * @returns {{ store: ReturnType<typeof createStore>, view: ReturnType<typeof createView>, ready: Promise<boolean>, destroy: () => void }}
 * `ready` se resuelve cuando termina la carga inicial (con `true` si salió bien). `destroy` detiene el reloj del cronómetro.
 */
export function initApp({ document: doc = globalThis.document, api = createApiClient() } = {}) {
  const store = createStore({ api });
  const view = createView(doc);
  const { form, list, board, calendar, viewButtons, calPrev, calNext, calToday, clearButton, filterButtons, searchInput, priorityFilter, labelFilter, clearFiltersButton, retryButton, dismissErrorButton, dismissNoticeButton, importForm } = view.elements;

  // El estado manda: cada cambio vuelve a dibujar la pantalla.
  store.subscribe((state) => {
    view.render(state);
    syncClock();
  });

  // Reloj del cronómetro: solo corre mientras hay alguna tarea en marcha (cada segundo se actualiza solo su texto).
  /** @type {ReturnType<typeof setInterval> | null} */
  let clock = null;
  function syncClock() {
    const needed = view.hasRunningTimer();
    if (needed && clock === null) clock = setInterval(() => view.tick(Date.now()), 1000);
    else if (!needed && clock !== null) {
      clearInterval(clock);
      clock = null;
    }
  }
  const apiBase = doc.querySelector('meta[name="api-base-url"]')?.getAttribute("content");
  if (apiBase) view.setExportLinks(apiBase);
  view.render(store.getState());
  syncClock();

  /** Id de la fila (<li>) a la que pertenece un elemento, o undefined. */
  // (`li[data-id]`: las subtareas viven en un `li` anidado que NO es la fila de la tarea)
  const rowId = (/** @type {Element | null} */ element) => /** @type {HTMLElement | null | undefined} */ (element?.closest("li[data-id]"))?.dataset.id;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (store.getState().busy) return; // defensa en profundidad: el botón ya está desactivado, pero un envío programático podría saltárselo
    const { title, priority, fields } = view.readForm();
    try {
      // La validación del título se hace aquí, sin red; el servidor vuelve a validar (nunca se confía en el cliente).
      if (await store.addTask(title, priority, fields)) {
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
    const id = rowId(target);
    if (!id) return;
    if (target.matches(".task-check")) {
      await store.toggleTask(id);
      view.focusTask(id, ".task-check"); // la lista se redibuja: devolvemos el foco para no perder el sitio con el teclado
    } else if (target.matches(".task-status")) {
      await store.setTaskStatus(id, /** @type {HTMLSelectElement} */ (target).value);
      view.focusTask(id, ".task-status");
    } else if (target.matches(".checklist-item")) {
      await store.toggleChecklistItem(id, target.dataset.itemId ?? "");
      view.focusChecklistItem(id, target.dataset.itemId ?? "");
    }
  });

  list.addEventListener("click", async (event) => {
    const target = /** @type {HTMLElement} */ (event.target);

    const timerButton = target.closest(".task-timer-toggle");
    if (timerButton) {
      const id = rowId(timerButton);
      const task = store.getState().tasks.find((candidate) => candidate.id === id);
      if (!id || !task) return;
      await (task.timerStartedAt === null ? store.startTimer(id) : store.stopTimer(id));
      view.focusTask(id, ".task-timer-toggle");
      return;
    }

    const labelButton = /** @type {HTMLElement | null} */ (target.closest(".task-label"));
    if (labelButton) {
      store.setLabelFilter(labelButton.dataset.label);
      return;
    }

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
      if (await store.saveEdit(edit.id, { title: edit.title, priority: edit.priority, fields: edit.fields })) view.focusTask(edit.id, ".task-edit");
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

  // Vistas: lista, tablero y calendario
  for (const button of viewButtons) button.addEventListener("click", () => store.setView(button.dataset.view));

  // Tablero: botones para mover o editar, y arrastrar y soltar (el arrastre no sustituye a los botones: el teclado también puede)
  board.addEventListener("click", async (event) => {
    const target = /** @type {HTMLElement} */ (event.target);
    const card = /** @type {HTMLElement | null} */ (target.closest(".board-card"));
    const id = card?.dataset.id;
    if (!id) return;
    const move = /** @type {HTMLElement | null} */ (target.closest(".board-move"));
    if (move) {
      await store.setTaskStatus(id, move.dataset.to);
      view.focusCard(id, ".board-move");
      return;
    }
    if (target.closest(".board-edit")) {
      store.openForEdit(id);
      view.focusEditTitle();
    }
  });
  board.addEventListener("dragstart", (event) => {
    const card = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (event.target).closest?.(".board-card"));
    if (!card?.dataset.id || !event.dataTransfer) return;
    event.dataTransfer.setData("text/plain", card.dataset.id);
    event.dataTransfer.effectAllowed = "move";
  });
  board.addEventListener("dragover", (event) => {
    const column = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (event.target).closest?.(".board-column"));
    if (!column) return;
    event.preventDefault(); // sin esto el navegador no permite soltar
    view.highlightColumn(column);
  });
  board.addEventListener("dragleave", (event) => {
    if (!board.contains(/** @type {Node | null} */ (event.relatedTarget))) view.highlightColumn(null);
  });
  board.addEventListener("drop", async (event) => {
    const column = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (event.target).closest?.(".board-column"));
    view.highlightColumn(null);
    const id = event.dataTransfer?.getData("text/plain");
    if (!column || !id) return;
    event.preventDefault();
    await store.setTaskStatus(id, column.dataset.status);
  });
  board.addEventListener("dragend", () => view.highlightColumn(null));

  // Calendario: navegar por meses y abrir una tarea para editarla
  calPrev.addEventListener("click", () => store.shiftMonth(-1));
  calNext.addEventListener("click", () => store.shiftMonth(1));
  calToday.addEventListener("click", () => store.resetMonth());
  calendar.addEventListener("click", (event) => {
    const task = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (event.target).closest(".cal-task"));
    if (!task?.dataset.id) return;
    store.openForEdit(task.dataset.id);
    view.focusEditTitle();
  });

  for (const button of filterButtons) {
    button.addEventListener("click", () => store.setStatus(button.dataset.filter));
  }

  searchInput.addEventListener("input", () => store.setQuery(searchInput.value));
  priorityFilter.addEventListener("change", () => store.setPriorityFilter(priorityFilter.value));
  labelFilter.addEventListener("change", () => store.setLabelFilter(labelFilter.value));
  clearFiltersButton.addEventListener("click", () => {
    store.clearFilters();
    view.focusSearch();
  });

  clearButton.addEventListener("click", () => store.clearCompleted());
  retryButton.addEventListener("click", () => store.load());
  dismissErrorButton.addEventListener("click", () => store.dismissError());
  dismissNoticeButton.addEventListener("click", () => store.dismissNotice());

  // Importar: el archivo se lee en el navegador y se envía como JSON (la API valida cada campo).
  importForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const { file, mode } = view.readImport();
    const payload = await prepareImport(file, mode, doc.defaultView?.FileReader ?? globalThis.FileReader);
    if ("error" in payload) {
      view.showImportError(payload.error);
      return;
    }
    if (mode === "replace" && !doc.defaultView?.confirm("Se sustituirán TODAS tus tareas por las del archivo. ¿Continuar?")) return;
    view.clearImportError();
    if (await store.importTasks(payload.value)) view.resetImport();
  });

  // Carga inicial: pide las tareas al servidor.
  const ready = store.load();

  return {
    store,
    view,
    ready,
    destroy() {
      if (clock !== null) clearInterval(clock);
      clock = null;
    },
  };
}

/** Tamaño máximo de archivo que se intenta importar (el servidor aplica el mismo límite). */
const MAX_IMPORT_BYTES = 1_000_000;

/** @param {File} file @param {typeof FileReader} Reader @returns {Promise<string>} */
function readText(file, Reader) {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const reader = new Reader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

/**
 * Lee y prepara el archivo elegido. No valida las tareas (eso lo hace el servidor): solo el tipo, el tamaño y que el JSON se pueda leer.
 * @param {File | null} file
 * @param {string} mode
 * @param {typeof FileReader} Reader Constructor de `FileReader` del documento (en los tests, el de jsdom).
 * @returns {Promise<{ value: { mode: "merge" | "replace", format: "json" | "csv", data: unknown } } | { error: string }>}
 */
async function prepareImport(file, mode, Reader) {
  if (!file) return { error: "Elige primero un archivo .json o .csv." };
  if (file.size > MAX_IMPORT_BYTES) return { error: "El archivo es demasiado grande (máximo 1 MB)." };
  const name = file.name.toLowerCase();
  const format = name.endsWith(".csv") ? "csv" : name.endsWith(".json") ? "json" : null;
  if (format === null) return { error: "Solo se pueden importar archivos .json o .csv." };
  const importMode = mode === "replace" ? "replace" : "merge";
  let text;
  try {
    text = await readText(file, Reader);
  } catch {
    return { error: "No se pudo leer el archivo." };
  }
  if (format === "csv") return { value: { mode: importMode, format, data: text } };
  try {
    return { value: { mode: importMode, format, data: JSON.parse(text) } };
  } catch {
    return { error: "El archivo no es un JSON válido." };
  }
}
