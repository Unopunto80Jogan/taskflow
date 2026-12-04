// Vista: lee y escribe el DOM. No contiene lógica de negocio ni habla con la red.
import {
  BOARD_COLUMNS,
  checklistProgress,
  collectLabels,
  dueState,
  elapsedMs,
  filterTasks,
  formatDate,
  formatDuration,
  getStats,
  groupByStatus,
  hasActiveCriteria,
  monthGrid,
  monthOf,
  monthTitle,
  shiftMonth,
  tasksByDueDate,
} from "../domain/tasks.js";
import { checklistToText } from "../domain/validation.js";

/** @typedef {import("../domain/tasks.js").Task} Task */
/** @typedef {import("../state/store.js").State} State */

const PRIORITY_LABEL = { low: "Baja", medium: "Media", high: "Alta" };
// Las clases de Tailwind se escriben COMPLETAS para que el compilador las detecte.
const PRIORITY_CLASS = { low: "text-green-600", medium: "text-amber-600", high: "text-red-600" };
const DUE_CLASS = { overdue: "bg-red-100 text-red-700", today: "bg-amber-100 text-amber-800", soon: "bg-amber-50 text-amber-700", later: "bg-slate-100 text-slate-600", none: "bg-slate-100 text-slate-500" };
const PRIORITY_CHIP = { low: "bg-green-100 text-green-700", medium: "bg-amber-100 text-amber-800", high: "bg-red-100 text-red-700" };
const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
/** Tareas visibles por día en el calendario; el resto se resume en «+N más». */
const CALENDAR_DAY_LIMIT = 3;
const RECURRENCE_LABEL = { daily: "Cada día", weekly: "Cada semana", monthly: "Cada mes" };

/** Fecha de hoy (calendario LOCAL del usuario) en formato AAAA-MM-DD. @param {number} now */
export function localToday(now) {
  const date = new Date(now);
  const two = (/** @type {number} */ n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Texto de la fecha límite según su situación. @param {string} date @param {ReturnType<typeof dueState>} state */
function dueText(date, state) {
  if (state === "overdue") return `Vencida · ${formatDate(date)}`;
  if (state === "today") return "Vence hoy";
  return `Vence ${formatDate(date)}`;
}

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
  /** @type {HTMLTemplateElement} */ const fieldsTemplate = must(doc, "#task-fields-template");
  /** @type {HTMLElement} */ const newFieldsSlot = must(doc, "#new-task-fields");
  /** @type {HTMLSelectElement} */ const labelFilter = must(doc, "#filter-label");
  /** @type {HTMLElement} */ const noticeBox = must(doc, "#notice");
  /** @type {HTMLElement} */ const noticeMessage = must(doc, "#notice-message");
  /** @type {HTMLButtonElement} */ const dismissNoticeButton = must(doc, "#dismiss-notice");
  /** @type {HTMLFormElement} */ const importForm = must(doc, "#import-form");
  /** @type {HTMLInputElement} */ const importFile = must(doc, "#import-file");
  /** @type {HTMLSelectElement} */ const importMode = must(doc, "#import-mode");
  /** @type {HTMLElement} */ const importError = must(doc, "#import-error");
  const viewButtons = /** @type {HTMLButtonElement[]} */ ([...doc.querySelectorAll("[data-view]")]);
  /** @type {HTMLElement} */ const board = must(doc, "#board");
  /** @type {HTMLElement} */ const calendar = must(doc, "#calendar");
  /** @type {HTMLElement} */ const calTitle = must(doc, "#cal-title");
  /** @type {HTMLElement} */ const calGrid = must(doc, "#cal-grid");
  /** @type {HTMLElement} */ const calNoDate = must(doc, "#cal-nodate");
  /** @type {HTMLButtonElement} */ const calPrev = must(doc, "#cal-prev");
  /** @type {HTMLButtonElement} */ const calNext = must(doc, "#cal-next");
  /** @type {HTMLButtonElement} */ const calToday = must(doc, "#cal-today");
  /** @type {HTMLElement} */ const networkStatus = must(doc, "#network-status");
  /** @type {HTMLElement} */ const networkStatusText = must(doc, "#network-status-text");
  /** @type {HTMLElement} */ const networkError = must(doc, "#network-error");
  /** @type {HTMLElement} */ const networkErrorMessage = must(doc, "#network-error-message");
  /** @type {HTMLElement} */ const retryWrapper = must(doc, "#retry-wrapper");
  /** @type {HTMLButtonElement} */ const retryButton = must(doc, "#retry-load");
  /** @type {HTMLButtonElement} */ const dismissErrorButton = must(doc, "#dismiss-error");
  const filterButtons = /** @type {HTMLButtonElement[]} */ ([...doc.querySelectorAll("[data-filter]")]);

  /** Inserta una copia de los campos Planner en un contenedor y devuelve su raíz. @param {Element} slot @returns {HTMLElement} */
  function mountFields(slot) {
    slot.replaceChildren(fieldsTemplate.content.cloneNode(true));
    return /** @type {HTMLElement} */ (must(slot, ".task-fields"));
  }
  const newFields = mountFields(newFieldsSlot);

  /** @param {HTMLElement} root @param {string} selector @returns {string} */
  const valueOf = (root, selector) => /** @type {HTMLInputElement} */ (must(root, selector)).value;

  /** Lee los campos Planner de un formulario (todo en texto, como los escribe el usuario). @param {HTMLElement} root */
  function readFields(root) {
    return {
      description: valueOf(root, ".f-description"),
      status: valueOf(root, ".f-status"),
      startDate: valueOf(root, ".f-start"),
      dueDate: valueOf(root, ".f-due"),
      labels: valueOf(root, ".f-labels"),
      assignee: valueOf(root, ".f-assignee"),
      recurrence: valueOf(root, ".f-recurrence"),
      checklist: valueOf(root, ".f-checklist"),
    };
  }

  /** Rellena los campos con los datos de una tarea (con .value: nunca se interpreta HTML). @param {HTMLElement} root @param {Task} task */
  function writeFields(root, task) {
    /** @param {string} selector @param {string} value */
    const set = (selector, value) => {
      /** @type {HTMLInputElement} */ (must(root, selector)).value = value;
    };
    set(".f-description", task.description);
    set(".f-status", task.status);
    set(".f-start", task.startDate ?? "");
    set(".f-due", task.dueDate ?? "");
    set(".f-labels", task.labels.join(", "));
    set(".f-assignee", task.assignee ?? "");
    set(".f-recurrence", task.recurrence ?? "");
    set(".f-checklist", checklistToText(task.checklist));
  }

  /** @param {string} text @param {string} classes @returns {HTMLSpanElement} */
  function chip(text, classes) {
    const element = doc.createElement("span");
    element.className = `chip ${classes}`;
    element.textContent = text;
    return element;
  }

  /** Texto del cronómetro de una fila. @param {Pick<Task, "timeSpentMs" | "timerStartedAt">} task @param {number} now */
  const elapsedText = (task, now) => {
    const ms = elapsedMs(task, now);
    return ms > 0 || task.timerStartedAt !== null ? `Tiempo: ${formatDuration(ms)}` : "";
  };

  /**
   * Construye la fila de una tarea a partir de la plantilla.
   * @param {Task} task
   * @param {boolean} animate Si es la tarea recién creada.
   * @param {number} now Instante actual (cronómetro y plazos).
   * @returns {HTMLElement}
   */
  function buildTaskElement(task, animate, now) {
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

    // --- Planner: plazo, responsable, repetición y etiquetas ---
    node.dataset.status = task.status;
    const due = dueState(task, localToday(now));
    const chips = [];
    if (task.dueDate !== null) chips.push(chip(dueText(task.dueDate, due === "none" ? "later" : due), DUE_CLASS[due === "none" ? "none" : due]));
    if (task.startDate !== null) chips.push(chip(`Inicio ${formatDate(task.startDate)}`, DUE_CLASS.none));
    if (task.assignee !== null) chips.push(chip(`Resp.: ${task.assignee}`, "bg-slate-100 text-slate-700"));
    if (task.recurrence !== null) chips.push(chip(RECURRENCE_LABEL[task.recurrence], "bg-purple-100 text-purple-700"));
    for (const label of task.labels) {
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "task-label chip bg-indigo-100 text-indigo-700 hover:bg-indigo-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40";
      button.dataset.label = label;
      button.textContent = label;
      button.setAttribute("aria-label", `Filtrar por la etiqueta ${label}`);
      chips.push(button);
    }
    /** @type {HTMLElement} */ const meta = must(node, ".task-meta");
    meta.replaceChildren(...chips);
    meta.hidden = chips.length === 0;

    /** @type {HTMLElement} */ const description = must(node, ".task-description");
    description.textContent = task.description;
    description.hidden = task.description === "";

    // --- Subtareas (se pueden marcar sin abrir el editor) ---
    const progress = checklistProgress(task);
    const checklist = /** @type {HTMLDetailsElement} */ (must(node, ".task-checklist"));
    checklist.hidden = progress.total === 0;
    must(checklist, ".task-checklist-summary").textContent = `Subtareas ${progress.done}/${progress.total}`;
    must(checklist, ".task-checklist-items").replaceChildren(
      ...task.checklist.map((item) => {
        const row = doc.createElement("li");
        const label = doc.createElement("label");
        label.className = "flex items-center gap-2";
        const box = doc.createElement("input");
        box.type = "checkbox";
        box.className = "checklist-item h-4 w-4 cursor-pointer accent-primary";
        box.checked = item.done;
        box.dataset.itemId = item.id;
        const text = doc.createElement("span");
        text.textContent = item.text;
        if (item.done) text.classList.add("line-through", "text-slate-400");
        label.append(box, text);
        row.append(label);
        return row;
      }),
    );

    // --- Estado y cronómetro ---
    /** @type {HTMLSelectElement} */ (must(node, ".task-status")).value = task.status;
    must(node, ".task-status").setAttribute("aria-label", `Estado de: ${task.title}`);
    const running = task.timerStartedAt !== null;
    /** @type {HTMLButtonElement} */ const toggle = must(node, ".task-timer-toggle");
    toggle.textContent = running ? "Parar cronómetro" : "Iniciar cronómetro";
    toggle.setAttribute("aria-label", `${running ? "Parar" : "Iniciar"} cronómetro: ${task.title}`);
    toggle.hidden = task.completed;
    must(node, ".task-elapsed").textContent = elapsedText(task, now);
    if (running) {
      node.dataset.timeSpent = String(task.timeSpentMs);
      node.dataset.timerStarted = String(task.timerStartedAt);
    }
    return node;
  }

  /** @param {string} text @param {string} classes @param {string} [label] @returns {HTMLButtonElement} */
  function smallButton(text, classes, label) {
    const button = doc.createElement("button");
    button.type = "button";
    button.className = classes;
    button.textContent = text;
    if (label) button.setAttribute("aria-label", label);
    return button;
  }

  /**
   * Tarjeta del tablero: título, plazo, etiquetas y botones para mover o editar.
   * @param {Task} task @param {number} now
   * @returns {HTMLElement}
   */
  function buildCard(task, now) {
    const card = doc.createElement("article");
    card.className = "board-card flex cursor-grab flex-col gap-2 rounded-lg border border-slate-200 bg-white p-2 shadow-sm";
    card.draggable = true;
    card.dataset.id = task.id;
    const title = doc.createElement("p");
    title.className = "break-words font-semibold";
    title.textContent = task.title; // textContent: el texto del usuario nunca se interpreta como HTML (XSS)
    if (task.completed) title.classList.add("line-through", "text-slate-400");

    const due = dueState(task, localToday(now));
    const chips = [chip(PRIORITY_LABEL[task.priority], PRIORITY_CHIP[task.priority])];
    if (task.dueDate !== null) chips.push(chip(dueText(task.dueDate, due === "none" ? "later" : due), DUE_CLASS[due]));
    if (task.assignee !== null) chips.push(chip(`Resp.: ${task.assignee}`, "bg-slate-100 text-slate-700"));
    for (const label of task.labels) chips.push(chip(label, "bg-indigo-100 text-indigo-700"));
    const chipRow = doc.createElement("div");
    chipRow.className = "flex flex-wrap gap-1";
    chipRow.append(...chips);

    const progress = checklistProgress(task);
    const info = doc.createElement("p");
    info.className = "text-xs text-slate-500";
    info.textContent = [progress.total > 0 ? `Subtareas ${progress.done}/${progress.total}` : "", elapsedText(task, now)].filter(Boolean).join(" · ");
    info.hidden = info.textContent === "";

    const actions = doc.createElement("div");
    actions.className = "flex flex-wrap gap-1";
    const index = BOARD_COLUMNS.findIndex((column) => column.status === task.status);
    const before = BOARD_COLUMNS[index - 1];
    const after = BOARD_COLUMNS[index + 1];
    const buttonClass = "btn !px-2 !py-1 !text-xs";
    if (before) {
      const move = smallButton(`← ${before.label}`, `board-move ${buttonClass}`, `Mover «${task.title}» a ${before.label}`);
      move.dataset.to = before.status;
      actions.append(move);
    }
    if (after) {
      const move = smallButton(`${after.label} →`, `board-move ${buttonClass}`, `Mover «${task.title}» a ${after.label}`);
      move.dataset.to = after.status;
      actions.append(move);
    }
    actions.append(smallButton("Editar", `board-edit ${buttonClass}`, `Editar: ${task.title}`));
    card.append(title, chipRow, info, actions);
    return card;
  }

  /** @param {readonly Task[]} visible @param {number} now */
  function renderBoard(visible, now) {
    const groups = groupByStatus(visible);
    for (const column of /** @type {NodeListOf<HTMLElement>} */ (board.querySelectorAll(".board-column"))) {
      const status = /** @type {"todo" | "in_progress" | "done"} */ (column.dataset.status);
      must(column, ".board-count").textContent = String(groups[status].length);
      must(column, ".board-cards").replaceChildren(
        ...(groups[status].length > 0
          ? groups[status].map((task) => buildCard(task, now))
          : [Object.assign(doc.createElement("p"), { className: "p-2 text-center text-xs text-slate-400", textContent: "Sin tareas" })]),
      );
    }
  }

  /** @param {readonly Task[]} visible @param {number} now @param {number} monthOffset */
  function renderCalendar(visible, now, monthOffset) {
    const today = localToday(now);
    const month = shiftMonth(monthOf(today), monthOffset);
    calTitle.textContent = monthTitle(month);
    const byDate = tasksByDueDate(visible);
    const cells = monthGrid(month)
      .flat()
      .map((day) => {
        const tasks = byDate.get(day.date) ?? [];
        const cell = doc.createElement("div");
        cell.className = `cal-day flex min-h-20 flex-col gap-1 rounded border p-1 text-xs ${day.inMonth ? "border-slate-200 bg-white" : "border-slate-100 bg-slate-50 text-slate-400"}${day.date === today ? " ring-2 ring-primary" : ""}`;
        cell.dataset.date = day.date;
        cell.setAttribute("aria-label", `${formatDate(day.date)}: ${tasks.length === 0 ? "sin tareas" : tasks.length === 1 ? "1 tarea" : `${tasks.length} tareas`}`);
        const number = doc.createElement("span");
        number.className = "font-semibold";
        number.textContent = String(Number(day.date.slice(8)));
        cell.append(number);
        for (const task of tasks.slice(0, CALENDAR_DAY_LIMIT)) {
          const due = dueState(task, today);
          const button = smallButton(task.title, `cal-task truncate rounded px-1 py-0.5 text-left ${task.completed ? "bg-green-50 text-slate-400 line-through" : DUE_CLASS[due]} focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40`, `Editar: ${task.title} (${formatDate(day.date)})`);
          button.dataset.id = task.id;
          cell.append(button);
        }
        if (tasks.length > CALENDAR_DAY_LIMIT) {
          const more = doc.createElement("span");
          more.className = "text-slate-500";
          more.textContent = `+${tasks.length - CALENDAR_DAY_LIMIT} más`;
          cell.append(more);
        }
        return cell;
      });
    calGrid.replaceChildren(...WEEKDAYS.map((name) => Object.assign(doc.createElement("div"), { className: "p-1 text-center text-xs font-bold text-slate-500", textContent: name })), ...cells);
    const withoutDate = visible.filter((task) => task.dueDate === null).length;
    calNoDate.hidden = withoutDate === 0;
    calNoDate.textContent = `${withoutDate} ${withoutDate === 1 ? "tarea sin fecha límite" : "tareas sin fecha límite"} (se ven en la lista y el tablero).`;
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
    writeFields(mountFields(must(node, ".edit-fields")), task);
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
    elements: { form, list, board, calendar, viewButtons, calPrev, calNext, calToday, clearButton, filterButtons, searchInput, priorityFilter, labelFilter, clearFiltersButton, retryButton, dismissErrorButton, dismissNoticeButton, importForm },

    /**
     * Dibuja el estado completo: estado de la red, lista, filtros, contador y estadísticas.
     * @param {Readonly<State>} state
     * @param {number} [now] Instante actual (los tests lo fijan).
     */
    render(state, now = Date.now()) {
      const visible = filterTasks(state.tasks, state.criteria);
      list.replaceChildren(
        ...visible.map((task) => (task.id === state.editingId ? buildEditElement(task) : buildTaskElement(task, task.id === state.lastAddedId, now)))
      );

      // Solo una de las tres vistas está visible; el tablero y el calendario se dibujan con las tareas ya filtradas.
      list.hidden = state.view !== "list";
      board.hidden = state.view !== "board";
      calendar.hidden = state.view !== "calendar";
      if (state.view === "board") renderBoard(visible, now);
      if (state.view === "calendar") renderCalendar(visible, now, state.monthOffset);
      for (const button of viewButtons) {
        const active = button.dataset.view === state.view;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      }

      noticeBox.hidden = state.notice === null;
      noticeMessage.textContent = state.notice ?? "";

      // Las etiquetas del filtro salen de las tareas; la elegida se conserva aunque desaparezca (así no engaña).
      const labels = collectLabels(state.tasks);
      if (state.criteria.label !== "all" && !labels.includes(state.criteria.label)) labels.push(state.criteria.label);
      const signature = labels.join("\u0000");
      if (labelFilter.dataset.signature !== signature) {
        labelFilter.dataset.signature = signature;
        const all = doc.createElement("option");
        all.value = "all";
        all.textContent = "Todas";
        labelFilter.replaceChildren(all, ...labels.map((label) => Object.assign(doc.createElement("option"), { value: label, textContent: label })));
      }
      if (labelFilter.value !== state.criteria.label) labelFilter.value = state.criteria.label;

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
      emptyState.hidden = state.view !== "list" || visible.length > 0 || state.status !== "ready";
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

    /** @returns {{ title: string, priority: string, fields: ReturnType<typeof readFields> }} Valores actuales del formulario de alta. */
    readForm: () => ({ title: input.value, priority: prioritySelect.value, fields: readFields(newFields) }),

    /**
     * Actualiza SOLO el texto del cronómetro de las tareas en marcha (cada segundo), sin redibujar la lista.
     * @param {number} now
     */
    tick(now) {
      for (const row of /** @type {NodeListOf<HTMLElement>} */ (list.querySelectorAll(".task[data-timer-started]"))) {
        const timerStartedAt = Number(row.dataset.timerStarted);
        const timeSpentMs = Number(row.dataset.timeSpent);
        must(row, ".task-elapsed").textContent = elapsedText({ timeSpentMs, timerStartedAt }, now);
      }
    },

    /** ¿Hay algún cronómetro en marcha en pantalla? */
    hasRunningTimer: () => list.querySelector(".task[data-timer-started]") !== null,

    /**
     * Resalta (o deja de resaltar) la columna del tablero sobre la que se arrastra una tarjeta.
     * @param {Element | null} column
     */
    highlightColumn(column) {
      for (const cards of board.querySelectorAll(".board-cards")) cards.classList.remove("ring-2", "ring-primary");
      column?.querySelector(".board-cards")?.classList.add("ring-2", "ring-primary");
    },

    /** Foco a una subtarea de una fila (sin selectores con ids, que obligarían a escapar). @param {string} id @param {string} itemId */
    focusChecklistItem(id, itemId) {
      const row = [...list.children].find((child) => /** @type {HTMLElement} */ (child).dataset.id === id);
      const box = [...(row?.querySelectorAll(".checklist-item") ?? [])].find((element) => /** @type {HTMLElement} */ (element).dataset.itemId === itemId);
      /** @type {HTMLElement | undefined} */ (box)?.focus();
    },

    /** Foco a un botón de una tarjeta del tablero tras redibujar. @param {string} id @param {string} selector */
    focusCard(id, selector) {
      const card = [...board.querySelectorAll(".board-card")].find((element) => /** @type {HTMLElement} */ (element).dataset.id === id);
      /** @type {HTMLElement | null | undefined} */ (card?.querySelector(selector))?.focus();
    },

    /** Lee el formulario de importación. @returns {{ file: File | null, mode: string }} */
    readImport: () => ({ file: importFile.files?.[0] ?? null, mode: importMode.value }),

    /** @param {string} message */
    showImportError(message) {
      importError.textContent = message;
      importError.hidden = false;
    },

    clearImportError() {
      importError.hidden = true;
    },

    resetImport() {
      importForm.reset();
      importError.hidden = true;
    },

    /** Apunta los enlaces de exportación al prefijo de la API de la página. @param {string} baseUrl */
    setExportLinks(baseUrl) {
      const root = baseUrl.replace(/\/+$/, "");
      must(doc, "#export-json").setAttribute("href", `${root}/tasks/export?format=json`);
      must(doc, "#export-csv").setAttribute("href", `${root}/tasks/export?format=csv`);
    },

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
     * @returns {{ id: string, title: string, priority: string, fields: ReturnType<typeof readFields> } | null} `null` si no hay ninguna fila en edición.
     */
    readEditForm() {
      const row = /** @type {HTMLElement | null} */ (list.querySelector(".task-editing"));
      if (!row) return null;
      return {
        id: row.dataset.id ?? "",
        title: /** @type {HTMLInputElement} */ (must(row, ".edit-title")).value,
        priority: /** @type {HTMLSelectElement} */ (must(row, ".edit-priority")).value,
        fields: readFields(must(row, ".task-fields")),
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
