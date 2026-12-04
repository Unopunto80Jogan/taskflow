// Panel de estadísticas: pide el informe a la API (con los filtros elegidos), lo valida y dibuja los indicadores y gráficos.
// Todo lo que viene de la red es entrada no fiable: se comprueba la FORMA del informe y los textos se insertan con
// `textContent` (en charts.js), nunca como HTML.
import { ApiError, createApiClient } from "../api/client.js";
import { formatDate, formatSpan, localDay } from "../domain/tasks.js";
import { columnChart, createTooltip, el, emptyNote, hBars, legend, lineChart, segmentedBar, tableView } from "./charts.js";

const PRIORITY_LABEL = { high: "Alta", medium: "Media", low: "Baja" };
const PERIOD_DAYS = { all: null, 7: 7, 30: 30, 90: 90 };

/** @param {unknown} value @returns {value is number} */
const isNum = (value) => typeof value === "number" && Number.isFinite(value);
/** @param {unknown} value @returns {value is number | null} */
const isNumOrNull = (value) => value === null || isNum(value);
/** @param {unknown} value @returns {value is Record<string, any>} */
const isObj = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Comprueba que la respuesta tiene la forma del informe (la red no es de fiar). Lanza un `ApiError` si no.
 * @param {unknown} raw
 * @returns {any}
 */
export function parseReport(raw) {
  const bad = () => new ApiError("El servidor ha enviado un informe con un formato que no se entiende.", { status: 200, code: "INVALID_RESPONSE" });
  if (!isObj(raw)) throw bad();
  const { totals, deadlines, cycleTime, timeTracking, checklist, facets } = raw;
  const groups = (/** @type {unknown} */ list) => Array.isArray(list) && list.every((g) => isObj(g) && typeof g.name === "string" && isNum(g.total) && isNum(g.done) && isNum(g.timeMs));
  const ok =
    isNum(raw.generatedAt) &&
    isObj(totals) && ["total", "todo", "inProgress", "done", "overdue", "dueToday", "dueNext7Days", "withoutDueDate", "recurring"].every((k) => isNum(totals[k])) && isNumOrNull(totals.completionRate) &&
    isObj(deadlines) && ["evaluated", "onTime", "late"].every((k) => isNum(deadlines[k])) && ["onTimeRate", "averageDaysLate", "maxDaysLate"].every((k) => isNumOrNull(deadlines[k])) &&
    isObj(cycleTime) && isNum(cycleTime.samples) && ["averageMs", "medianMs", "fastestMs", "slowestMs"].every((k) => isNumOrNull(cycleTime[k])) &&
    isObj(timeTracking) && ["totalMs", "tasksTracked", "runningTimers"].every((k) => isNum(timeTracking[k])) && isNumOrNull(timeTracking.averagePerTaskMs) &&
    isObj(checklist) && isNum(checklist.items) && isNum(checklist.done) &&
    groups(raw.byPriority) && groups(raw.byLabel) && groups(raw.byAssignee) &&
    Array.isArray(raw.weekly) && raw.weekly.every((w) => isObj(w) && typeof w.weekStart === "string" && isNum(w.created) && isNum(w.completed) && isNum(w.timeMs)) &&
    Array.isArray(raw.recentlyCompleted) && raw.recentlyCompleted.every((t) => isObj(t) && typeof t.title === "string" && typeof t.priority === "string" && isNum(t.cycleTimeMs) && isNum(t.timeSpentMs)) &&
    isObj(facets) && Array.isArray(facets.labels) && facets.labels.every((l) => typeof l === "string") && Array.isArray(facets.assignees) && facets.assignees.every((a) => typeof a === "string");
  if (!ok) throw bad();
  return raw;
}

/** 12,5 (coma decimal, como se lee en español). @param {number} n */
const percent = (n) => `${String(n).replace(".", ",")} %`;
/** «1 día» / «3 días». @param {number} n */
const days = (n) => `${n} ${n === 1 ? "día" : "días"}`;

/**
 * @param {object} [options]
 * @param {Document} [options.document]
 * @param {import("../api/client.js").ApiClient} [options.api]
 * @param {() => number} [options.now] Reloj (los tests lo fijan).
 */
export function initDashboard({ document: doc = globalThis.document, api = createApiClient(), now = Date.now } = {}) {
  const $ = (/** @type {string} */ selector) => {
    const element = doc.querySelector(selector);
    if (!element) throw new Error(`Falta el elemento ${selector} en la página.`);
    return /** @type {HTMLElement} */ (element);
  };
  const root = $("#dash-root");
  const tip = createTooltip(doc);
  const selects = { period: /** @type {HTMLSelectElement} */ ($("#f-period")), priority: /** @type {HTMLSelectElement} */ ($("#f-priority")), label: /** @type {HTMLSelectElement} */ ($("#f-label")), assignee: /** @type {HTMLSelectElement} */ ($("#f-assignee")) };
  const clearButton = $("#f-clear");
  const exportLink = $("#export-stats");

  let sequence = 0;

  /** Filtros de la API según los selectores. @returns {Record<string, string>} */
  function currentFilters() {
    /** @type {Record<string, string>} */
    const filters = {};
    const span = PERIOD_DAYS[/** @type {keyof typeof PERIOD_DAYS} */ (selects.period.value)] ?? null;
    if (span !== null) filters.from = localDay(now() - (span - 1) * 86_400_000);
    if (selects.priority.value) filters.priority = selects.priority.value;
    if (selects.label.value) filters.label = selects.label.value;
    if (selects.assignee.value) filters.assignee = selects.assignee.value;
    return filters;
  }

  /** Rellena un selector con opciones, conservando la elegida aunque ya no exista. @param {HTMLSelectElement} select @param {string[]} values @param {string} allText */
  function fillSelect(select, values, allText) {
    const chosen = select.value;
    const options = chosen !== "" && !values.includes(chosen) ? [...values, chosen] : values;
    select.replaceChildren(Object.assign(doc.createElement("option"), { value: "", textContent: allText }), ...options.map((value) => Object.assign(doc.createElement("option"), { value, textContent: value })));
    select.value = chosen;
  }

  /** @param {string} label @param {string} value @param {string} [sub] @param {string} [icon] */
  function tile(label, value, sub, icon) {
    const box = el(doc, "div", "rounded-xl border border-slate-200 bg-white p-3 shadow-sm");
    box.setAttribute("role", "listitem");
    const head = el(doc, "p", "text-xs text-viz-muted");
    if (icon) head.append(el(doc, "span", "mr-1 text-viz-late", icon));
    head.append(label);
    box.append(head, el(doc, "p", "mt-1 text-2xl font-semibold text-viz-ink", value));
    if (sub) box.append(el(doc, "p", "mt-0.5 text-xs text-viz-muted", sub));
    return box;
  }

  /** @param {any} report */
  function renderOverview(report) {
    const { totals, deadlines, cycleTime, timeTracking } = report;
    $("#hero-value").textContent = deadlines.onTimeRate === null ? "—" : percent(deadlines.onTimeRate);
    $("#hero-sub").textContent =
      deadlines.evaluated === 0 ? "Todavía no hay tareas completadas con fecha límite." : `${deadlines.onTime} de ${deadlines.evaluated} tareas con fecha límite se completaron a tiempo.`;
    $("#kpis").replaceChildren(
      tile("Tareas", String(totals.total), `${totals.done} completadas`),
      tile("Completadas", totals.completionRate === null ? "—" : percent(totals.completionRate), `${totals.inProgress} en curso · ${totals.todo} por hacer`),
      tile("Vencidas", String(totals.overdue), "Sin completar y fuera de plazo", totals.overdue > 0 ? "▲" : undefined),
      tile("Vencen hoy", String(totals.dueToday), `${totals.dueNext7Days} en los próximos 7 días`),
      tile("Tiempo medio de ciclo", formatSpan(cycleTime.averageMs), cycleTime.medianMs === null ? "Aún sin completadas" : `Mediana ${formatSpan(cycleTime.medianMs)}`),
      tile("Tiempo cronometrado", formatSpan(timeTracking.totalMs), `${timeTracking.tasksTracked} tareas · ${timeTracking.runningTimers} en marcha`),
      tile("Retraso medio", deadlines.averageDaysLate === null ? "—" : days(deadlines.averageDaysLate), deadlines.maxDaysLate === null ? "Sin retrasos" : `Máximo ${days(deadlines.maxDaysLate)}`),
      tile("Sin fecha límite", String(totals.withoutDueDate), `${totals.recurring} se repiten`),
    );
  }

  /** @param {any} report */
  function renderStatus(report) {
    const { totals } = report;
    const host = $("#card-status");
    if (totals.total === 0) return host.replaceChildren(emptyNote(doc, "No hay tareas con estos filtros."));
    const parts = /** @type {Array<{ name: string, value: number, color: import("./charts.js").ColorKey }>} */ ([
      { name: "Por hacer", value: totals.todo, color: "todo" },
      { name: "En curso", value: totals.inProgress, color: "progress" },
      { name: "Hecha", value: totals.done, color: "done" },
    ]);
    return host.replaceChildren(
      segmentedBar(doc, tip, parts, { ariaLabel: `Estado de las tareas: ${parts.map((p) => `${p.value} ${p.name.toLowerCase()}`).join(", ")}` }),
      legend(doc, parts.map((p) => ({ name: p.name, value: String(p.value), color: p.color }))),
      tableView(doc, ["Estado", "Tareas", "%"], parts.map((p) => [p.name, String(p.value), percent(Math.round((p.value / totals.total) * 1000) / 10)])),
    );
  }

  /** @param {any} report */
  function renderDeadlines(report) {
    const { deadlines, totals } = report;
    const host = $("#card-deadlines");
    if (deadlines.evaluated === 0) return host.replaceChildren(emptyNote(doc, "Aún no hay tareas completadas con fecha límite."));
    const parts = /** @type {Array<{ name: string, value: number, color: import("./charts.js").ColorKey, icon: string }>} */ ([
      { name: "A tiempo", value: deadlines.onTime, color: "done", icon: "✓" },
      { name: "Con retraso", value: deadlines.late, color: "late", icon: "▲" },
    ]);
    const note = deadlines.late === 0 ? "Ninguna tarea se ha entregado tarde." : `Retraso medio: ${days(deadlines.averageDaysLate ?? 0)} (máximo ${days(deadlines.maxDaysLate ?? 0)}).`;
    const withoutDeadline = Math.max(0, totals.done - deadlines.evaluated);
    return host.replaceChildren(
      segmentedBar(doc, tip, parts, { ariaLabel: `Plazos: ${deadlines.onTime} a tiempo y ${deadlines.late} con retraso` }),
      legend(doc, parts.map((p) => ({ name: `${p.icon} ${p.name}`, value: String(p.value), color: p.color }))),
      el(doc, "p", "mt-2 text-sm text-viz-ink", note),
      ...(withoutDeadline > 0 ? [el(doc, "p", "mt-1 text-xs text-viz-muted", `${withoutDeadline} completadas sin fecha límite no se evalúan.`)] : []),
      tableView(doc, ["Resultado", "Tareas"], parts.map((p) => [p.name, String(p.value)])),
    );
  }

  /** @param {any} report */
  function renderWeekly(report) {
    const host = $("#card-weekly");
    /** @type {Array<{ weekStart: string, created: number, completed: number, timeMs: number }>} */
    const weeks = report.weekly;
    if (weeks.every((w) => w.created === 0 && w.completed === 0)) return host.replaceChildren(emptyNote(doc, "Todavía no hay actividad en las últimas 8 semanas."));
    const labels = weeks.map((w) => `${w.weekStart.slice(8)}/${w.weekStart.slice(5, 7)}`);
    const titles = weeks.map((w) => `Semana del ${formatDate(w.weekStart)}`);
    const series = /** @type {Array<{ name: string, values: number[], color: import("./charts.js").ColorKey }>} */ ([
      { name: "Creadas", values: weeks.map((w) => w.created), color: "created" },
      { name: "Completadas", values: weeks.map((w) => w.completed), color: "done" },
    ]);
    return host.replaceChildren(
      lineChart(doc, tip, { labels, titles, series, ariaLabel: "Tareas creadas y completadas por semana", width: 1000 }),
      legend(doc, series.map((s) => ({ name: s.name, color: s.color, line: true }))),
      tableView(doc, ["Semana", "Creadas", "Completadas"], weeks.map((w, i) => [titles[i], String(w.created), String(w.completed)])),
    );
  }

  /** @param {any} report */
  function renderWeekTime(report) {
    const host = $("#card-weektime");
    /** @type {Array<{ weekStart: string, timeMs: number }>} */
    const weeks = report.weekly;
    const max = Math.max(...weeks.map((w) => w.timeMs));
    if (max === 0) return host.replaceChildren(emptyNote(doc, "Aún no hay tiempo cronometrado en tareas completadas."));
    const hours = max >= 3 * 3_600_000; // en horas si hay ≥ 3 h; si no, en minutos
    const unit = hours ? 3_600_000 : 60_000;
    const suffix = hours ? "h" : "min";
    const trimmed = (/** @type {number} */ n) => String(Number(n.toFixed(2)));
    return host.replaceChildren(
      columnChart(doc, tip, {
        labels: weeks.map((w) => `${w.weekStart.slice(8)}/${w.weekStart.slice(5, 7)}`),
        titles: weeks.map((w) => `Semana del ${formatDate(w.weekStart)}`),
        values: weeks.map((w) => w.timeMs / unit),
        color: "accent",
        seriesName: "Tiempo cronometrado",
        ariaLabel: "Tiempo cronometrado en las tareas completadas cada semana",
        tick: (n) => `${trimmed(n)} ${suffix}`,
        format: (n) => formatSpan(Math.round(n * unit)),
      }),
      tableView(doc, ["Semana", "Tiempo"], weeks.map((w) => [`Semana del ${formatDate(w.weekStart)}`, formatSpan(w.timeMs)])),
    );
  }

  /** @param {any} report */
  function renderCycle(report) {
    const host = $("#card-cycle");
    const { cycleTime } = report;
    if (cycleTime.samples === 0) return host.replaceChildren(emptyNote(doc, "Aún no hay tareas completadas."));
    const grid = el(doc, "dl", "grid grid-cols-2 gap-3");
    for (const [label, value] of /** @type {Array<[string, number | null]>} */ ([
      ["Media", cycleTime.averageMs],
      ["Mediana", cycleTime.medianMs],
      ["La más rápida", cycleTime.fastestMs],
      ["La más lenta", cycleTime.slowestMs],
    ])) {
      const cell = el(doc, "div", "rounded-lg bg-slate-50 p-3");
      cell.append(el(doc, "dt", "text-xs text-viz-muted", label), el(doc, "dd", "mt-1 text-xl font-semibold text-viz-ink", formatSpan(value)));
      grid.append(cell);
    }
    return host.replaceChildren(grid, el(doc, "p", "mt-2 text-xs text-viz-muted", `Calculado sobre ${cycleTime.samples} ${cycleTime.samples === 1 ? "tarea completada" : "tareas completadas"}.`));
  }

  /** @param {any} report */
  function renderPriority(report) {
    const host = $("#card-priority");
    /** @type {Array<{ name: "high" | "medium" | "low", total: number, done: number, timeMs: number }>} */
    const groups = report.byPriority;
    if (groups.every((g) => g.total === 0)) return host.replaceChildren(emptyNote(doc, "No hay tareas con estos filtros."));
    return host.replaceChildren(
      hBars(
        doc,
        tip,
        groups.map((g) => ({
          name: PRIORITY_LABEL[g.name] ?? g.name,
          value: g.total,
          color: g.name,
          text: `${g.done} de ${g.total} hechas`,
          rows: [
            { color: g.name, name: "Tareas", value: String(g.total) },
            { color: "done", name: "Hechas", value: String(g.done) },
            { color: "accent", name: "Tiempo cronometrado", value: formatSpan(g.timeMs) },
          ],
        })),
      ),
    );
  }

  /**
   * @param {string} hostId @param {Array<{ name: string, total: number, done: number, timeMs: number }>} groups @param {string} empty
   */
  function renderGroups(hostId, groups, empty) {
    const host = $(hostId);
    if (groups.length === 0) return host.replaceChildren(emptyNote(doc, empty));
    return host.replaceChildren(
      hBars(
        doc,
        tip,
        groups.map((g) => ({
          name: g.name,
          value: g.total,
          color: "accent",
          text: `${g.done} de ${g.total} hechas`,
          rows: [
            { color: "accent", name: "Tareas", value: String(g.total) },
            { color: "done", name: "Hechas", value: String(g.done) },
            { color: "accent", name: "Tiempo cronometrado", value: formatSpan(g.timeMs) },
          ],
        })),
      ),
    );
  }

  /** @param {any} report */
  function renderChecklist(report) {
    const host = $("#card-checklist");
    const { checklist } = report;
    if (checklist.items === 0) return host.replaceChildren(emptyNote(doc, "Ninguna tarea tiene subtareas."));
    const parts = /** @type {Array<{ name: string, value: number, color: import("./charts.js").ColorKey }>} */ ([
      { name: "Hechas", value: checklist.done, color: "done" },
      { name: "Pendientes", value: checklist.items - checklist.done, color: "todo" },
    ]);
    return host.replaceChildren(
      segmentedBar(doc, tip, parts, { ariaLabel: `Subtareas: ${checklist.done} de ${checklist.items} hechas`, unit: "subtareas" }),
      legend(doc, parts.map((p) => ({ name: p.name, value: String(p.value), color: p.color }))),
    );
  }

  /** @param {any} report */
  function renderRecent(report) {
    const host = $("#card-recent");
    /** @type {any[]} */
    const rows = report.recentlyCompleted;
    if (rows.length === 0) return host.replaceChildren(emptyNote(doc, "Aún no hay tareas completadas."));
    const table = el(doc, "table", "w-full min-w-[34rem] text-left text-sm");
    const head = el(doc, "tr");
    for (const name of ["Tarea", "Prioridad", "Hasta completarla", "Cronometrado", "Plazo"]) head.append(el(doc, "th", "border-b border-viz-grid py-2 pr-3 text-xs font-semibold text-viz-muted", name));
    const thead = el(doc, "thead");
    thead.append(head);
    const body = el(doc, "tbody");
    for (const task of rows) {
      const tr = el(doc, "tr");
      const cell = (/** @type {string} */ text, className = "") => el(doc, "td", `border-b border-viz-grid py-2 pr-3 ${className}`, text);
      const deadline = el(doc, "td", "border-b border-viz-grid py-2 pr-3");
      if (task.onTime === null || task.onTime === undefined) deadline.append(el(doc, "span", "text-viz-muted", "Sin fecha límite"));
      else if (task.onTime) deadline.append(el(doc, "span", "mr-1 text-viz-done", "✓"), "A tiempo");
      else deadline.append(el(doc, "span", "mr-1 text-viz-late", "▲"), `${days(task.daysLate ?? 0)} de retraso`);
      tr.append(cell(task.title, "max-w-xs break-words font-medium text-viz-ink"), cell(PRIORITY_LABEL[/** @type {keyof typeof PRIORITY_LABEL} */ (task.priority)] ?? task.priority), cell(formatSpan(task.cycleTimeMs), "tabular-nums"), cell(task.timeSpentMs > 0 ? formatSpan(task.timeSpentMs) : "—", "tabular-nums"), deadline);
      body.append(tr);
    }
    table.append(thead, body);
    return host.replaceChildren(table);
  }

  /** @param {any} report */
  function render(report) {
    $("#loading").hidden = true;
    $("#overview").hidden = false;
    $("#charts").hidden = false;
    renderOverview(report);
    renderStatus(report);
    renderDeadlines(report);
    renderWeekly(report);
    renderWeekTime(report);
    renderCycle(report);
    renderPriority(report);
    renderChecklist(report);
    renderGroups("#card-labels", report.byLabel, "Ninguna tarea tiene etiquetas.");
    renderGroups("#card-assignees", report.byAssignee, "Ninguna tarea tiene responsable.");
    renderRecent(report);
    fillSelect(selects.label, report.facets.labels, "Todas");
    fillSelect(selects.assignee, report.facets.assignees, "Todos");
    $("#updated").textContent = `Actualizado a las ${new Date(report.generatedAt).toLocaleTimeString("es-ES")}`;
  }

  /** @param {string} message @param {boolean} visible */
  function showError(message, visible) {
    $("#dash-error").hidden = !visible;
    $("#dash-error-message").textContent = message;
  }

  /** Pide el informe con los filtros actuales. Devuelve `true` si salió bien. */
  async function load() {
    const mine = ++sequence;
    const filters = currentFilters();
    root.classList.add("opacity-60"); // el contenido se queda donde está, atenuado, mientras se recarga
    root.setAttribute("aria-busy", "true");
    const query = new URLSearchParams(filters).toString();
    exportLink.setAttribute("href", `${doc.querySelector('meta[name="api-base-url"]')?.getAttribute("content") || "/api/v1"}/stats${query ? `?${query}` : ""}`);
    clearButton.hidden = Object.keys(filters).length === 0;
    try {
      const report = parseReport(await api.getStats(filters));
      if (mine !== sequence) return false; // llegó una respuesta más antigua que otra ya pedida: se ignora
      showError("", false);
      render(report);
      return true;
    } catch (error) {
      if (mine !== sequence) return false;
      showError(error instanceof ApiError ? error.message : "Ha ocurrido un error inesperado. Recarga la página e inténtalo de nuevo.", true);
      $("#loading").hidden = true;
      return false;
    } finally {
      if (mine === sequence) {
        root.classList.remove("opacity-60");
        root.setAttribute("aria-busy", "false");
      }
    }
  }

  for (const select of Object.values(selects)) select.addEventListener("change", () => void load());
  clearButton.addEventListener("click", () => {
    selects.period.value = "all";
    selects.priority.value = "";
    selects.label.value = "";
    selects.assignee.value = "";
    void load();
  });
  $("#refresh").addEventListener("click", () => void load());
  $("#dash-retry").addEventListener("click", () => void load());
  $("#filters").addEventListener("submit", (event) => event.preventDefault());

  const ready = load();
  return { load, ready, tip };
}
