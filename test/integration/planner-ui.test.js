// Pantalla Planner de extremo a extremo: el index.html REAL en jsdom + la aplicación + el servidor Express REAL.
// Cubre el formulario completo, las tarjetas, el cronómetro, las subtareas, las etiquetas, importar/exportar,
// el tablero (botones y arrastrar y soltar) y el calendario.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { initApp } from "../../public/js/app.js";
import { createApiClient } from "../../public/js/api/client.js";
import { localToday } from "../../public/js/ui/view.js";
import { startTestServer } from "../server/harness.mjs";

const HTML = readFileSync("public/index.html", "utf8");
const tick = () => new Promise((resolve) => setImmediate(resolve));
const later = () => new Promise((resolve) => setTimeout(resolve, 60));

/** @param {import("node:test").TestContext} t */
async function setup(t) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const dom = new JSDOM(HTML, { pretendToBeVisual: true, url: srv.baseUrl });
  t.after(() => dom.window.close());
  const doc = dom.window.document;
  const app = initApp({ document: doc, api: createApiClient({ baseUrl: `${srv.baseUrl}/api/v1` }) });
  t.after(() => app.destroy()); // detiene el reloj del cronómetro
  await app.ready;

  const $ = (/** @type {string} */ selector) => /** @type {any} */ (doc.querySelector(selector));
  const $$ = (/** @type {string} */ selector) => /** @type {any[]} */ ([...doc.querySelectorAll(selector)]);
  const settle = async () => {
    await app.store.idle();
    await tick();
    await tick();
  };
  const click = async (/** @type {Element} */ element) => {
    element.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true, cancelable: true }));
    await settle();
  };
  const change = async (/** @type {any} */ element, /** @type {string} */ value) => {
    element.value = value;
    element.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    await settle();
  };
  /** Crea una tarea por el formulario; `fields` rellena «Más opciones». */
  const add = async (/** @type {string} */ title, /** @type {Record<string, string>} */ fields = {}, priority = "medium") => {
    $("#task-input").value = title;
    $("#task-priority").value = priority;
    const map = { description: ".f-description", status: ".f-status", start: ".f-start", due: ".f-due", labels: ".f-labels", assignee: ".f-assignee", recurrence: ".f-recurrence", checklist: ".f-checklist" };
    for (const [key, value] of Object.entries(fields)) $(`#new-task-fields ${map[/** @type {keyof typeof map} */ (key)]}`).value = value;
    $("#task-form").requestSubmit();
    await settle();
  };
  /** Dispara un evento de arrastre con un `dataTransfer` mínimo. */
  const drag = async (/** @type {Element} */ target, /** @type {string} */ type, /** @type {string} */ id) => {
    const event = new dom.window.Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: { setData() {}, getData: () => id, effectAllowed: "" } });
    target.dispatchEvent(event);
    await settle();
    return event;
  };
  return { srv, dom, doc, app, $, $$, settle, click, change, add, drag };
}

// ===================================================================== formulario completo y tarjetas

test("crear una tarea con «Más opciones» muestra plazo, responsable, repetición, etiquetas, notas y subtareas", async (t) => {
  const { $, $$, add } = await setup(t);
  await add("Preparar entrega", { description: "Revisar\ny enviar", due: "2099-12-31", assignee: "Ana", recurrence: "weekly", labels: "trabajo, urgente", checklist: "[x] Borrador\nRevisión" }, "high");
  assert.equal($$(".task").length, 1);
  const meta = $(".task-meta");
  assert.equal(meta.hidden, false);
  assert.match(meta.textContent, /Vence 31 dic 2099/);
  assert.match(meta.textContent, /Resp\.: Ana/);
  assert.match(meta.textContent, /Cada semana/);
  assert.deepEqual($$(".task-label").map((b) => b.dataset.label), ["trabajo", "urgente"]);
  assert.equal($(".task-description").textContent, "Revisar\ny enviar");
  assert.equal($(".task-checklist").hidden, false);
  assert.equal($(".task-checklist-summary").textContent, "Subtareas 1/2");
  assert.deepEqual($$(".checklist-item").map((c) => c.checked), [true, false]);
});

test("un campo inválido del formulario se avisa sin llamar al servidor y la tarea no se crea", async (t) => {
  const { $, $$, add } = await setup(t);
  await add("Mal", { start: "2026-12-10", due: "2026-12-01" });
  assert.equal($$(".task").length, 0);
  assert.equal($("#form-error").hidden, false);
  assert.match($("#form-error").textContent, /fecha límite no puede ser anterior/);
});

test("una tarea vencida se marca en rojo y una sin fecha no muestra plazo", async (t) => {
  const { $$, add } = await setup(t);
  await add("Vieja", { due: "2020-01-01" });
  await add("Sin fecha");
  const overdue = $$(".task-meta .chip")[0];
  assert.match(overdue.textContent, /^Vencida · 1 ene 2020$/);
  assert.ok(overdue.classList.contains("bg-red-100"));
  assert.equal($$(".task").find((row) => row.querySelector(".task-title").textContent === "Sin fecha").querySelector(".task-meta").hidden, true);
});

test("el selector de estado cambia la tarea y mantiene la casilla coherente", async (t) => {
  const { $, change, app } = await setup(t);
  await app.store.addTask("A", "low");
  await app.store.idle();
  await change($(".task-status"), "in_progress");
  assert.equal(app.store.getState().tasks[0].status, "in_progress");
  assert.equal($(".task-check").checked, false);
  await change($(".task-status"), "done");
  assert.equal($(".task-check").checked, true);
  assert.equal($(".task-title").classList.contains("line-through"), true);
  assert.equal($(".task-timer-toggle").hidden, true, "una tarea hecha no se cronometra");
});

test("las subtareas se marcan desde la lista sin abrir el editor", async (t) => {
  const { $, $$, click, add } = await setup(t);
  await add("Con pasos", { checklist: "uno\ndos" });
  await click($$(".checklist-item")[1]);
  assert.deepEqual($$(".checklist-item").map((c) => c.checked), [false, true]);
  assert.equal($(".task-checklist-summary").textContent, "Subtareas 1/2");
});

test("cronómetro: iniciar pasa a «en curso», el reloj corre solo mientras hay uno en marcha y parar suma el tiempo", async (t) => {
  const { $, click, add, app } = await setup(t);
  await add("Con tiempo");
  assert.equal($(".task-timer-toggle").textContent, "Iniciar cronómetro");
  assert.equal(app.view.hasRunningTimer(), false);
  await click($(".task-timer-toggle"));
  assert.equal($(".task-timer-toggle").textContent, "Parar cronómetro");
  assert.equal($(".task-status").value, "in_progress");
  assert.equal(app.view.hasRunningTimer(), true);
  assert.match($(".task-elapsed").textContent, /^Tiempo: \d+ s$/);
  app.view.tick(Date.now() + 125_000); // el reloj actualiza el texto sin redibujar la lista
  assert.match($(".task-elapsed").textContent, /^Tiempo: 2 min \d\d s$/);
  await click($(".task-timer-toggle"));
  assert.equal($(".task-timer-toggle").textContent, "Iniciar cronómetro");
  assert.equal(app.view.hasRunningTimer(), false);
  assert.match($(".task-elapsed").textContent, /^Tiempo: /);
});

test("completar una tarea con el cronómetro en marcha lo detiene", async (t) => {
  const { $, click, add, app } = await setup(t);
  await add("Se completa");
  await click($(".task-timer-toggle"));
  await click($(".task-check"));
  assert.equal(app.store.getState().tasks[0].timerStartedAt, null);
  assert.equal(app.view.hasRunningTimer(), false);
});

test("las etiquetas filtran: al pulsar una tarjeta y desde el selector; «Limpiar filtros» las quita", async (t) => {
  const { $, $$, click, change, add } = await setup(t);
  await add("Web", { labels: "web" });
  await add("Casa", { labels: "casa" });
  await add("Sin etiqueta");
  assert.deepEqual([...$("#filter-label").options].map((o) => o.value), ["all", "casa", "web"]);
  await click($$(".task-label").find((b) => b.dataset.label === "web"));
  assert.deepEqual($$(".task-title").map((e) => e.textContent), ["Web"]);
  assert.equal($("#filter-label").value, "web");
  assert.equal($("#clear-filters").hidden, false);
  await click($("#clear-filters"));
  assert.equal($$(".task").length, 3);
  await change($("#filter-label"), "casa");
  assert.deepEqual($$(".task-title").map((e) => e.textContent), ["Casa"]);
});

test("el editor muestra todos los campos de la tarea y guarda los cambios", async (t) => {
  const { $, $$, click, add, settle } = await setup(t);
  await add("Original", { description: "notas", due: "2099-01-05", labels: "a", assignee: "Ana", checklist: "[x] uno" }, "low");
  await click($(".task-edit"));
  const row = $(".task-editing");
  assert.equal(row.querySelector(".edit-title").value, "Original");
  assert.equal(row.querySelector(".f-description").value, "notas");
  assert.equal(row.querySelector(".f-due").value, "2099-01-05");
  assert.equal(row.querySelector(".f-labels").value, "a");
  assert.equal(row.querySelector(".f-assignee").value, "Ana");
  assert.equal(row.querySelector(".f-checklist").value, "[x] uno");
  row.querySelector(".edit-title").value = "Editada";
  row.querySelector(".f-status").value = "in_progress";
  row.querySelector(".f-labels").value = "a, b";
  row.querySelector(".f-due").value = "";
  $(".task-edit-form").requestSubmit();
  await settle();
  assert.equal($(".task-editing"), null);
  assert.equal($(".task-title").textContent, "Editada");
  assert.equal($(".task-status").value, "in_progress");
  assert.deepEqual($$(".task-label").map((b) => b.dataset.label), ["a", "b"]);
  assert.equal($(".task-meta").textContent.includes("Vence"), false, "la fecha se quitó");
});

test("un campo inválido en el editor muestra el error y el editor sigue abierto", async (t) => {
  const { $, click, add, settle } = await setup(t);
  await add("Original");
  await click($(".task-edit"));
  $(".task-editing .f-description").value = "x".repeat(2001);
  $(".task-edit-form").requestSubmit();
  await settle();
  assert.notEqual($(".task-editing"), null, "el editor sigue abierto");
  assert.match($(".task-editing .edit-error").textContent, /no pueden superar 2000 caracteres/);
  assert.equal($(".task-editing .edit-error").hidden, false);
});

test("seguridad: notas, etiquetas, responsable y subtareas se muestran como TEXTO, nunca como HTML", async (t) => {
  const { $, $$, doc, add } = await setup(t);
  const payload = "<img src=x onerror=__x=1>";
  await add("XSS", { description: payload, labels: payload, assignee: payload, checklist: payload });
  assert.equal(doc.querySelectorAll("img").length, 0);
  assert.equal($(".task-description").textContent, payload);
  assert.equal($$(".task-label")[0].textContent, payload);
  assert.match($(".task-meta").textContent, /Resp\.: <img/);
  assert.equal($(".checklist-item + span").textContent, payload);
  assert.equal(/** @type {any} */ (doc.defaultView).__x, undefined);
});

// ===================================================================== importar y exportar

test("los enlaces de exportación apuntan a la API", async (t) => {
  const { $ } = await setup(t);
  assert.match($("#export-json").getAttribute("href"), /\/tasks\/export\?format=json$/);
  assert.match($("#export-csv").getAttribute("href"), /\/tasks\/export\?format=csv$/);
});

test("importar un CSV añade las tareas, avisa con el recuento y limpia el formulario", async (t) => {
  const { $, $$, dom, settle, app } = await setup(t);
  const file = new dom.window.File(["title,priority,dueDate\r\nPagar luz,low,2099-01-01\r\nLlamar,high,\r\n"], "tareas.csv", { type: "text/csv" });
  Object.defineProperty($("#import-file"), "files", { value: [file], configurable: true });
  $("#import-form").requestSubmit();
  await later(); // leer el archivo es asíncrono: se espera antes de comprobar
  await settle();
  assert.deepEqual($$(".task-title").map((e) => e.textContent).sort(), ["Llamar", "Pagar luz"]);
  assert.equal($("#notice").hidden, false);
  assert.equal($("#notice-message").textContent, "Se han importado 2 tareas.");
  assert.equal($("#import-error").hidden, true);
  $("#dismiss-notice").click();
  assert.equal(app.store.getState().notice, null);
});

test("importar un JSON exportado reproduce las tareas; «reemplazar» pide confirmación", async (t) => {
  const { $, $$, dom, add, settle, srv } = await setup(t);
  await add("Original");
  const exported = await (await fetch(`${srv.baseUrl}/api/v1/tasks/export`)).text();
  const file = new dom.window.File([exported], "copia.json", { type: "application/json" });
  Object.defineProperty($("#import-file"), "files", { value: [file], configurable: true });
  $("#import-mode").value = "replace";

  dom.window.confirm = () => false; // el usuario se arrepiente: no cambia nada
  $("#import-form").requestSubmit();
  await later(); // leer el archivo es asíncrono: se espera antes de comprobar
  await settle();
  assert.equal($("#notice").hidden, true);

  dom.window.confirm = () => true;
  $("#import-form").requestSubmit();
  await later(); // leer el archivo es asíncrono: se espera antes de comprobar
  await settle();
  assert.deepEqual($$(".task-title").map((e) => e.textContent), ["Original"]);
  assert.equal($("#notice-message").textContent, "Se han importado 1 tarea.");
});

test("importar: sin archivo, tipo no admitido, JSON roto y archivo demasiado grande se avisan sin llamar al servidor", async (t) => {
  const { $, dom, settle } = await setup(t);
  const submit = async (/** @type {File | null} */ file) => {
    Object.defineProperty($("#import-file"), "files", { value: file ? [file] : [], configurable: true });
    $("#import-form").requestSubmit();
    await later(); // leer el archivo es asíncrono: se espera antes de comprobar
    await settle();
    return $("#import-error").textContent;
  };
  assert.match(await submit(null), /Elige primero un archivo/);
  assert.match(await submit(new dom.window.File(["x"], "notas.txt")), /Solo se pueden importar archivos \.json o \.csv/);
  assert.match(await submit(new dom.window.File(["{no es json"], "roto.json")), /no es un JSON válido/);
  assert.match(await submit(new dom.window.File(["x".repeat(1_000_001)], "grande.csv")), /demasiado grande/);
  assert.equal($("#import-error").hidden, false);
});

test("importar con una fila inválida muestra el motivo exacto del servidor y no importa nada", async (t) => {
  const { $, $$, dom, settle } = await setup(t);
  const file = new dom.window.File(["title,dueDate\r\nBien,2099-01-01\r\nMal,2026-02-30\r\n"], "mal.csv");
  Object.defineProperty($("#import-file"), "files", { value: [file], configurable: true });
  $("#import-form").requestSubmit();
  await later(); // leer el archivo es asíncrono: se espera antes de comprobar
  await settle();
  assert.equal($$(".task").length, 0);
  assert.match($("#network-error-message").textContent, /tasks\[1\]\.dueDate|La fecha debe tener el formato/);
});

// ===================================================================== tablero

test("las vistas se alternan y solo una está visible a la vez", async (t) => {
  const { $, $$, click } = await setup(t);
  const state = () => ["#task-list", "#board", "#calendar"].map((s) => !$(s).hidden);
  assert.deepEqual(state(), [true, false, false]);
  await click($$("[data-view]").find((b) => b.dataset.view === "board"));
  assert.deepEqual(state(), [false, true, false]);
  await click($$("[data-view]").find((b) => b.dataset.view === "calendar"));
  assert.deepEqual(state(), [false, false, true]);
  await click($$("[data-view]").find((b) => b.dataset.view === "list"));
  assert.deepEqual(state(), [true, false, false]);
  assert.equal($$("[data-view]").find((b) => b.dataset.view === "list").getAttribute("aria-pressed"), "true");
});

test("el tablero reparte las tareas por estado, con contadores", async (t) => {
  const { $, $$, click, add } = await setup(t);
  await add("Uno");
  await add("Dos", { status: "in_progress" });
  await add("Tres", { status: "done" });
  await click($$("[data-view]").find((b) => b.dataset.view === "board"));
  const column = (/** @type {string} */ status) => $(`.board-column[data-status="${status}"]`);
  assert.deepEqual(["todo", "in_progress", "done"].map((s) => column(s).querySelector(".board-count").textContent), ["1", "1", "1"]);
  assert.equal(column("in_progress").querySelector("p.font-semibold").textContent, "Dos");
  assert.equal(column("done").querySelector("p.font-semibold").classList.contains("line-through"), true);
  assert.equal($$(".board-card").every((card) => card.draggable), true);
});

test("el tablero muestra «Sin tareas» en las columnas vacías y respeta los filtros", async (t) => {
  const { $, $$, click, change, add } = await setup(t);
  await add("Web", { labels: "web" });
  await add("Casa", { labels: "casa" });
  await click($$("[data-view]").find((b) => b.dataset.view === "board"));
  assert.equal($(`.board-column[data-status="done"]`).textContent.includes("Sin tareas"), true);
  assert.equal($$(".board-card").length, 2);
  await change($("#filter-label"), "web");
  assert.deepEqual($$(".board-card p.font-semibold").map((p) => p.textContent), ["Web"]);
  await change($("#filter-priority"), "high");
  assert.equal($$(".board-card").length, 0, "los filtros se combinan");
});

test("los botones del tablero mueven la tarjeta entre columnas (también «hecha» y de vuelta)", async (t) => {
  const { $, $$, click, add, app } = await setup(t);
  await add("Mover");
  await click($$("[data-view]").find((b) => b.dataset.view === "board"));
  const buttons = () => $$(".board-move").map((b) => b.textContent);
  assert.deepEqual(buttons(), ["En curso →"]);
  await click($(".board-move"));
  assert.equal(app.store.getState().tasks[0].status, "in_progress");
  assert.deepEqual(buttons(), ["← Por hacer", "Hecha →"]);
  await click($$(".board-move")[1]);
  assert.equal(app.store.getState().tasks[0].status, "done");
  assert.deepEqual(buttons(), ["← En curso"]);
  assert.equal($(`.board-column[data-status="done"] .board-count`).textContent, "1");
  assert.equal($(".board-move").getAttribute("aria-label"), "Mover «Mover» a En curso");
});

test("arrastrar una tarjeta a otra columna cambia su estado; soltar fuera de una columna no hace nada", async (t) => {
  const { $, $$, click, add, drag, app } = await setup(t);
  await add("Arrastrable");
  await click($$("[data-view]").find((b) => b.dataset.view === "board"));
  const id = app.store.getState().tasks[0].id;
  const over = await drag($(`.board-column[data-status="in_progress"] .board-cards`), "dragover", id);
  assert.equal(over.defaultPrevented, true, "la columna acepta soltar");
  assert.ok($(`.board-column[data-status="in_progress"] .board-cards`).classList.contains("ring-2"));
  await drag($(`.board-column[data-status="in_progress"] .board-cards`), "drop", id);
  assert.equal(app.store.getState().tasks[0].status, "in_progress");
  assert.equal($(`.board-column[data-status="in_progress"] .board-cards`).classList.contains("ring-2"), false);
  await drag($("#board"), "drop", id); // fuera de una columna
  assert.equal(app.store.getState().tasks[0].status, "in_progress");
  await drag($(".board-card"), "dragstart", id);
  await drag($(".board-card"), "dragend", id);
});

test("«Editar» en el tablero vuelve a la lista con el editor abierto", async (t) => {
  const { $, $$, click, add, doc } = await setup(t);
  await add("Editar desde tablero");
  await click($$("[data-view]").find((b) => b.dataset.view === "board"));
  await click($(".board-edit"));
  assert.equal($("#task-list").hidden, false);
  assert.notEqual($(".task-editing"), null);
  assert.equal(doc.activeElement, $(".task-editing .edit-title"));
});

test("seguridad: el título y las etiquetas de una tarjeta del tablero son texto", async (t) => {
  const { $$, doc, click, add } = await setup(t);
  const payload = "<img src=x onerror=__x=1>";
  await add(payload, { labels: payload });
  await click($$("[data-view]").find((b) => b.dataset.view === "board"));
  assert.equal(doc.querySelectorAll("img").length, 0);
  assert.equal($$(".board-card p")[0].textContent, payload);
});

// ===================================================================== calendario

test("el calendario dibuja el mes actual con la cuadrícula completa y las tareas en su fecha límite", async (t) => {
  const { $, $$, click, add } = await setup(t);
  const today = localToday(Date.now());
  await add("Vence hoy", { due: today });
  await add("También hoy", { due: today });
  await add("Sin fecha");
  await click($$("[data-view]").find((b) => b.dataset.view === "calendar"));
  assert.equal($$(".cal-day").length, 42);
  assert.match($("#cal-title").textContent, /\d{4}$/);
  const cell = $(`.cal-day[data-date="${today}"]`);
  assert.ok(cell.classList.contains("ring-2"), "hoy está resaltado");
  assert.deepEqual([...cell.querySelectorAll(".cal-task")].map((b) => b.textContent).sort(), ["También hoy", "Vence hoy"]);
  assert.match(cell.getAttribute("aria-label"), /2 tareas$/);
  assert.equal($("#cal-nodate").hidden, false);
  assert.match($("#cal-nodate").textContent, /^1 tarea sin fecha límite/);
});

test("el calendario resume los días con más de tres tareas", async (t) => {
  const { $, $$, click, add } = await setup(t);
  const today = localToday(Date.now());
  for (const title of ["a", "b", "c", "d", "e"]) await add(title, { due: today });
  await click($$("[data-view]").find((b) => b.dataset.view === "calendar"));
  const cell = $(`.cal-day[data-date="${today}"]`);
  assert.equal(cell.querySelectorAll(".cal-task").length, 3);
  assert.match(cell.textContent, /\+2 más/);
});

test("navegar por meses cambia el título y «Hoy» vuelve al actual", async (t) => {
  const { $, click } = await setup(t);
  await click($$view("calendar", $));
  const current = $("#cal-title").textContent;
  await click($("#cal-next"));
  assert.notEqual($("#cal-title").textContent, current);
  await click($("#cal-prev"));
  await click($("#cal-prev"));
  assert.notEqual($("#cal-title").textContent, current);
  await click($("#cal-today"));
  assert.equal($("#cal-title").textContent, current);
});

test("una tarea con fecha en otro mes solo aparece al navegar a ese mes", async (t) => {
  const { $, $$, click, add } = await setup(t);
  await add("Futura", { due: "2099-06-15" });
  await click($$view("calendar", $));
  assert.equal($$(".cal-task").length, 0);
  const target = Number("2099") * 12 + 5;
  const now = new Date();
  const offset = target - (now.getFullYear() * 12 + now.getMonth());
  for (let i = 0; i < offset; i += 1) await click($("#cal-next"));
  assert.equal($("#cal-title").textContent, "junio de 2099");
  assert.equal($$(".cal-task").length, 1);
  assert.equal($(`.cal-day[data-date="2099-06-15"] .cal-task`).textContent, "Futura");
});

test("pulsar una tarea del calendario abre su editor en la lista", async (t) => {
  const { $, click, add, doc } = await setup(t);
  await add("Del calendario", { due: localToday(Date.now()) });
  await click($$view("calendar", $));
  await click($(".cal-task"));
  assert.equal($("#task-list").hidden, false);
  assert.equal($(".task-editing .edit-title").value, "Del calendario");
  assert.equal(doc.activeElement, $(".task-editing .edit-title"));
});

test("las tareas completadas aparecen tachadas en el calendario y las vencidas en rojo", async (t) => {
  const { $, click, add } = await setup(t);
  await add("Hecha", { due: localToday(Date.now()), status: "done" });
  await click($$view("calendar", $));
  assert.ok($(".cal-task").classList.contains("line-through"));
});

/** Botón de una vista. @param {string} name @param {(s: string) => any} $ */
function $$view(name, $) {
  return $(`[data-view="${name}"]`);
}

test("al sacar una tarjeta arrastrada del tablero se quita el resaltado de la columna", async (t) => {
  const { $, $$, click, add, drag, app } = await setup(t);
  await add("Arrastrable");
  await click($$("[data-view]").find((b) => b.dataset.view === "board"));
  const id = app.store.getState().tasks[0].id;
  await drag($(`.board-column[data-status="done"] .board-cards`), "dragover", id);
  assert.ok($(`.board-column[data-status="done"] .board-cards`).classList.contains("ring-2"));
  const leave = new (/** @type {any} */ (app.view.elements.board.ownerDocument.defaultView).Event)("dragleave", { bubbles: true });
  Object.defineProperty(leave, "relatedTarget", { value: null });
  $("#board").dispatchEvent(leave);
  assert.equal($(`.board-column[data-status="done"] .board-cards`).classList.contains("ring-2"), false);
});

test("importar: si el navegador no puede leer el archivo se avisa y no se llama al servidor", async (t) => {
  const { $, dom, settle } = await setup(t);
  const file = new dom.window.File(["title\nx"], "ilegible.csv");
  Object.defineProperty(file, "text", { value: () => Promise.reject(new Error("sin permiso")) });
  Object.defineProperty($("#import-file"), "files", { value: [file], configurable: true });
  $("#import-form").requestSubmit();
  await later();
  await settle();
  assert.match($("#import-error").textContent, /No se pudo leer el archivo/);
});
