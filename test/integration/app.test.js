// Tests de integración DE EXTREMO A EXTREMO: el index.html REAL en jsdom + la aplicación completa + el servidor
// Express REAL (puerto libre, peticiones HTTP de verdad), manejado como un usuario.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import { initApp } from "../../public/js/app.js";
import { createApiClient } from "../../public/js/api/client.js";
import { createTaskService } from "../../server/src/services/task.service.js";
import { startTestServer } from "../server/harness.mjs";

const HTML = readFileSync("public/index.html", "utf8");
const tick = () => new Promise((resolve) => setImmediate(resolve));

/**
 * `fetch` que se puede controlar: caer, retrasar la siguiente petición o responder otra cosa.
 * Sin tocar nada, deja pasar las peticiones al servidor real.
 */
function controllableFetch() {
  const ctl = {
    down: false,
    holdNext: false,
    override: /** @type {null | ((url: string, init: RequestInit) => Response | undefined)} */ (null),
    calls: /** @type {string[][]} */ ([]),
    credits: 0,
    gates: /** @type {Array<() => void>} */ ([]),
    release() {
      const open = ctl.gates.shift();
      if (open) open();
      else ctl.credits += 1;
    },
    /** @param {string} url @param {RequestInit} init */
    async fetch(url, init) {
      ctl.calls.push([String(init?.method ?? "GET"), String(url)]);
      const forced = ctl.override?.(String(url), init);
      if (forced) return forced;
      if (ctl.holdNext) {
        ctl.holdNext = false;
        if (ctl.credits > 0) ctl.credits -= 1;
        else await new Promise((resolve) => ctl.gates.push(resolve));
      }
      if (ctl.down) throw new TypeError("fetch failed");
      return fetch(url, init);
    },
  };
  return ctl;
}

/**
 * Monta la aplicación sobre un servidor (nuevo o reutilizado) y devuelve ayudantes para manejarla.
 * @param {import("node:test").TestContext} t
 * @param {object} [options]
 * @param {Awaited<ReturnType<typeof startTestServer>>} [options.server] Servidor ya levantado (para abrir "otra pestaña").
 * @param {ReturnType<typeof createTaskService>} [options.taskService]
 * @param {boolean} [options.waitReady] Si es false, no espera a la carga inicial (para ver el estado "cargando").
 * @param {ReturnType<typeof controllableFetch>} [options.net]
 */
async function setup(t, { server, taskService, waitReady = true, net = controllableFetch() } = {}) {
  const srv = server ?? (await startTestServer({ taskService }));
  if (!server) t.after(() => srv.close());
  // `url` da al documento un origen real (sin él, jsdom trata la página como "opaca" y no ofrece Storage)
  const dom = new JSDOM(HTML, { pretendToBeVisual: true, url: srv.baseUrl });
  t.after(() => dom.window.close());
  const doc = dom.window.document;
  const api = createApiClient({ baseUrl: `${srv.baseUrl}/api/v1`, fetch: (url, init) => net.fetch(url, init) });
  const app = initApp({ document: doc, api });
  if (waitReady) await app.ready;

  const $ = (/** @type {string} */ selector) => /** @type {any} */ (doc.querySelector(selector));
  const $$ = (/** @type {string} */ selector) => /** @type {any[]} */ ([...doc.querySelectorAll(selector)]);
  /** Espera a que no quede nada en curso (red y manejadores de eventos incluidos). */
  const settle = async () => {
    await app.store.idle();
    await tick();
    await tick();
  };
  return {
    server: srv,
    dom,
    doc,
    app,
    net,
    $,
    $$,
    settle,
    async add(/** @type {string} */ title, priority = "medium") {
      $("#task-input").value = title;
      $("#task-priority").value = priority;
      $("#task-form").requestSubmit();
      await settle();
    },
    async click(/** @type {Element} */ element) {
      element.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true, cancelable: true }));
      await settle();
    },
    search(/** @type {string} */ text) {
      $("#search-input").value = text;
      $("#search-input").dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    },
    filterPriority(/** @type {string} */ value) {
      $("#filter-priority").value = value;
      $("#filter-priority").dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    },
    key(/** @type {Element} */ element, /** @type {string} */ key) {
      element.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    },
    async submitEdit() {
      $(".task-edit-form").requestSubmit();
      await settle();
    },
    titles: () => $$(".task-title").map((el) => el.textContent),
    stats: () => ["total", "pending", "completed", "progress"].map((k) => $(`#stat-${k}`).textContent),
  };
}

// ================================================================ arranque y alta
test("al arrancar muestra el estado vacío y las estadísticas a cero", async (t) => {
  const { $, $$, stats } = await setup(t);
  assert.equal($("#empty-state").hidden, false);
  assert.equal($$(".task").length, 0);
  assert.deepEqual(stats(), ["0", "0", "0", "0%"]);
});

test("añadir una tarea la muestra, limpia el formulario y devuelve el foco al campo", async (t) => {
  const { $, $$, doc, add, stats } = await setup(t);
  await add("Estudiar Flexbox", "high");
  assert.equal($$(".task").length, 1);
  assert.equal($(".task-title").textContent, "Estudiar Flexbox");
  assert.equal($(".task-priority").textContent, "Alta");
  assert.equal($("#task-input").value, "");
  assert.equal(doc.activeElement, $("#task-input"));
  assert.equal($("#empty-state").hidden, true);
  assert.deepEqual(stats(), ["1", "1", "0", "0%"]);
});

test("la tarea nueva aparece la primera", async (t) => {
  const { add, titles } = await setup(t);
  await add("uno");
  await add("dos");
  assert.deepEqual(titles(), ["dos", "uno"]);
});

test("un título vacío muestra el error accesible y no crea tarea NI llama al servidor", async (t) => {
  const { $, $$, doc, add, net } = await setup(t);
  net.calls.length = 0;
  await add("   ");
  assert.equal($$(".task").length, 0);
  assert.equal($("#form-error").hidden, false);
  assert.equal($("#form-error").textContent, "La descripción no puede estar vacía.");
  assert.equal($("#task-input").getAttribute("aria-invalid"), "true");
  assert.equal($("#form-error").getAttribute("role"), "alert");
  assert.equal(doc.activeElement, $("#task-input"));
  assert.deepEqual(net.calls, [], "la validación del formulario no gasta una petición");
});

test("el error desaparece al añadir una tarea válida", async (t) => {
  const { $, add } = await setup(t);
  await add("");
  await add("ya sí");
  assert.equal($("#form-error").hidden, true);
  assert.equal($("#task-input").hasAttribute("aria-invalid"), false);
});

test("un título de más de 120 caracteres se rechaza con mensaje claro", async (t) => {
  const { $, $$, add } = await setup(t);
  await add("a".repeat(121));
  assert.equal($$(".task").length, 0);
  assert.match($("#form-error").textContent, /120/);
});

test("completar una tarea la tacha, actualiza estadísticas y CONSERVA el foco en su checkbox", async (t) => {
  const { $$, doc, add, click, stats } = await setup(t);
  await add("a");
  await add("b");
  await click($$(".task-check")[0]);
  assert.equal($$(".task-title")[0].classList.contains("line-through"), true);
  assert.deepEqual(stats(), ["2", "1", "1", "50%"]);
  assert.equal(doc.activeElement?.classList.contains("task-check"), true);
  assert.equal(doc.activeElement.closest(".task").dataset.id, $$(".task")[0].dataset.id);
  assert.equal($$(".task-check")[0].checked, true);
});

test("eliminar una tarea la quita y pasa el foco al siguiente botón Eliminar", async (t) => {
  const { $$, doc, add, click, titles } = await setup(t);
  await add("a");
  await add("b");
  await click($$(".task-delete")[0]);
  assert.deepEqual(titles(), ["a"]);
  assert.equal(doc.activeElement, $$(".task-delete")[0]);
});

test("al eliminar la última tarea el foco vuelve al campo de texto", async (t) => {
  const { $, $$, doc, add, click } = await setup(t);
  await add("sola");
  await click($$(".task-delete")[0]);
  assert.equal(doc.activeElement, $("#task-input"));
  assert.equal($("#empty-state").hidden, false);
});

test("los filtros muestran solo lo que corresponde y marcan el botón activo con aria-pressed", async (t) => {
  const { $, $$, add, click, titles } = await setup(t);
  await add("pendiente");
  await add("hecha");
  await click($$(".task-check")[0]); // "hecha" es la primera de la lista
  await click($('[data-filter="completed"]'));
  assert.deepEqual(titles(), ["hecha"]);
  assert.equal($('[data-filter="completed"]').getAttribute("aria-pressed"), "true");
  assert.equal($('[data-filter="all"]').getAttribute("aria-pressed"), "false");
  assert.equal($('[data-filter="completed"]').classList.contains("is-active"), true);
  await click($('[data-filter="pending"]'));
  assert.deepEqual(titles(), ["pendiente"]);
  await click($('[data-filter="all"]'));
  assert.equal(titles().length, 2);
});

test("un filtro sin resultados muestra el mensaje de lista vacía", async (t) => {
  const { $, add, click } = await setup(t);
  await add("pendiente");
  await click($('[data-filter="completed"]'));
  assert.equal($("#empty-state").hidden, false);
});

test("las estadísticas se calculan sobre TODAS las tareas aunque haya un filtro activo", async (t) => {
  const { $, add, click, stats } = await setup(t);
  await add("a");
  await add("b");
  await click($(".task-check"));
  await click($('[data-filter="completed"]'));
  assert.deepEqual(stats(), ["2", "1", "1", "50%"]);
});

test("Borrar completadas elimina solo las completadas", async (t) => {
  const { $, add, click, titles } = await setup(t);
  await add("a");
  await add("b");
  await click($(".task-check"));
  await click($("#clear-completed"));
  assert.deepEqual(titles(), ["a"]);
});

// ================================================================ persistencia (ahora, en el servidor)
test("persistencia: otra pestaña (otra instancia de la app) recupera las tareas desde el servidor", async (t) => {
  const first = await setup(t);
  await first.add("sobrevive", "high");
  await first.click(first.$(".task-check"));

  const second = await setup(t, { server: first.server });
  assert.deepEqual(second.titles(), ["sobrevive"]);
  assert.equal(second.$(".task-check").checked, true);
  assert.equal(second.$(".task-priority").textContent, "Alta");
});

test("la persistencia ya NO usa LocalStorage: no se guarda nada en el navegador", async (t) => {
  const { dom, add, click, $ } = await setup(t);
  await add("a");
  await click($(".task-check"));
  assert.equal(dom.window.localStorage.length, 0);
  assert.equal(dom.window.sessionStorage.length, 0);
});

test("el código del cliente no contiene ningún rastro de LocalStorage", () => {
  /** @param {string} dir @returns {string[]} */
  const walk = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]));
  const files = [...walk("public/js"), "public/index.html"];
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    assert.ok(!/localStorage|sessionStorage|taskflow\.tasks/i.test(source.replace(/^\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")), `${file} no debe usar almacenamiento del navegador`);
  }
});

test("los datos corruptos que llegan del servidor se descartan: la app arranca con lo válido", async (t) => {
  const net = controllableFetch();
  net.override = (url, init) => {
    if (init.method !== "GET" || !url.endsWith("/tasks")) return undefined;
    return new Response(
      JSON.stringify([
        { id: "ok", title: "válida", completed: false, priority: "low", createdAt: 1 },
        { id: "mal", title: "<b>sin campos</b>" },
        { id: "ok", title: "id repetido", completed: false, priority: "low", createdAt: 2 },
        null,
      ]),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  const { titles, $ } = await setup(t, { net });
  assert.deepEqual(titles(), ["válida"]);
  assert.equal($("#network-error").hidden, true);
});

// ================================================================ seguridad
test("SEGURIDAD: el título se trata como texto, nunca como HTML (XSS)", async (t) => {
  const { $, $$, doc, add } = await setup(t);
  const payload = '<img src=x onerror="window.__pwned = true"><script>window.__pwned = true</script>';
  await add(payload);
  assert.equal($(".task-title").textContent, payload);
  assert.equal($$(".task img").length, 0, "no debe haberse creado ningún <img>");
  assert.equal($$(".task script").length, 0, "no debe haberse creado ningún <script>");
  assert.equal(doc.defaultView.__pwned, undefined);
});

test("SEGURIDAD: un título con HTML guardado en el servidor se recupera y se pinta como texto", async (t) => {
  const first = await setup(t);
  await first.add("<b>negrita</b>");
  const again = await setup(t, { server: first.server });
  assert.equal(again.$(".task-title").textContent, "<b>negrita</b>");
  assert.equal(again.$$(".task b").length, 0);
});

test("SEGURIDAD: una tarea con HTML creada DIRECTAMENTE por la API (saltándose el formulario) también se pinta como texto", async (t) => {
  const service = createTaskService();
  service.crearTarea({ title: '<img src=x onerror="window.__pwned = true">', priority: "high" });
  const { $$, doc, titles } = await setup(t, { taskService: service });
  assert.deepEqual(titles(), ['<img src=x onerror="window.__pwned = true">']);
  assert.equal($$("#task-list img").length, 0);
  assert.equal(doc.defaultView.__pwned, undefined);
});

test("SEGURIDAD: el mensaje de error que envía el servidor se pinta como texto, nunca como HTML", async (t) => {
  const net = controllableFetch();
  net.override = (url, init) =>
    init.method === "POST"
      ? new Response(JSON.stringify({ error: { code: "VALIDATION_ERROR", message: '<img src=x onerror="window.__pwned = true">' } }), { status: 400, headers: { "Content-Type": "application/json" } })
      : undefined;
  const { $, $$, doc, add } = await setup(t, { net });
  await add("algo");
  assert.equal($("#network-error").hidden, false);
  assert.equal($("#network-error-message").textContent, '<img src=x onerror="window.__pwned = true">');
  assert.equal($$("#network-error img").length, 0);
  assert.equal(doc.defaultView.__pwned, undefined);
});

// ================================================================ accesibilidad y marcado
test("accesibilidad: cada checkbox y botón Eliminar tiene un nombre accesible con el texto de la tarea", async (t) => {
  const { $, add } = await setup(t);
  await add("Pagar luz");
  assert.equal($(".task-check").getAttribute("aria-label"), "Completar: Pagar luz");
  assert.equal($(".task-delete").getAttribute("aria-label"), "Eliminar: Pagar luz");
});

test("solo la tarea recién creada lleva la animación de entrada", async (t) => {
  const { $$, add } = await setup(t);
  await add("vieja");
  await add("nueva");
  const [nueva, vieja] = $$(".task");
  assert.equal(nueva.classList.contains("animate-task-in"), true);
  assert.equal(vieja.classList.contains("animate-task-in"), false);
});

test("la prioridad inválida del formulario cae a medium", async (t) => {
  const { $, add } = await setup(t);
  $("#task-priority").insertAdjacentHTML("beforeend", '<option value="urgente">Urgente</option>');
  await add("x", "urgente");
  assert.equal($(".task-priority").textContent, "Media");
});

test("el HTML real tiene los controles accesibles esperados", async (t) => {
  const { $, $$ } = await setup(t);
  assert.ok($('a[href="#main"]'), "enlace de salto al contenido");
  assert.ok($("main#main"));
  assert.equal($('label[for="task-input"]') !== null, true);
  assert.equal($('label[for="task-priority"]') !== null, true);
  assert.equal($("dl").getAttribute("aria-live"), "polite");
  const ids = $$("[id]").map((el) => el.id);
  assert.equal(new Set(ids).size, ids.length, "los ids deben ser únicos");
});

test("los avisos de red son accesibles: estado (status), alerta (alert) y botones con nombre", async (t) => {
  const { $ } = await setup(t);
  assert.equal($("#network-status").getAttribute("role"), "status");
  assert.equal($("#network-error").getAttribute("role"), "alert");
  assert.equal($("#retry-load").textContent.trim(), "Reintentar");
  assert.equal($("#dismiss-error").textContent.trim(), "Cerrar");
  assert.equal($("#network-status").hidden, true, "ocultos mientras no hacen falta");
  assert.equal($("#network-error").hidden, true);
});

// ================================================================ búsqueda y filtro por prioridad
async function seed(t) {
  const s = await setup(t);
  await s.add("Comprar pan", "low");
  await s.add("Estudiar Árbol binario", "high");
  await s.add("Pagar la luz", "high");
  await s.add("Llamar al médico", "medium");
  await s.click(s.$$(".task-check").find((c) => c.getAttribute("aria-label") === "Completar: Pagar la luz"));
  return s;
}

test("la búsqueda filtra al escribir, sin distinguir tildes ni mayúsculas", async (t) => {
  const { search, titles } = await seed(t);
  search("ARBOL");
  assert.deepEqual(titles(), ["Estudiar Árbol binario"]);
  search("medico");
  assert.deepEqual(titles(), ["Llamar al médico"]);
  search("");
  assert.equal(titles().length, 4);
});

test("el filtro por prioridad muestra solo esa prioridad", async (t) => {
  const { filterPriority, titles } = await seed(t);
  filterPriority("high");
  assert.deepEqual(titles().sort(), ["Estudiar Árbol binario", "Pagar la luz"]);
  filterPriority("all");
  assert.equal(titles().length, 4);
});

test("estado + prioridad + búsqueda se combinan y el contador lo refleja", async (t) => {
  const { $, $$, search, filterPriority, click, titles } = await seed(t);
  assert.equal($("#results-count").textContent, "Mostrando 4 de 4 tareas");
  filterPriority("high");
  await click($('[data-filter="pending"]'));
  assert.deepEqual(titles(), ["Estudiar Árbol binario"]);
  assert.equal($("#results-count").textContent, "Mostrando 1 de 4 tareas");
  search("luz");
  assert.equal($$(".task").length, 0);
  assert.equal($("#results-count").textContent, "Mostrando 0 de 4 tareas");
});

test("el contador usa el singular con una sola tarea y desaparece sin tareas", async (t) => {
  const { $, add } = await setup(t);
  assert.equal($("#results-count").textContent, "");
  await add("única");
  assert.equal($("#results-count").textContent, "Mostrando 1 de 1 tarea");
});

test("el mensaje de lista vacía distingue sin tareas de sin coincidencias", async (t) => {
  const { $, add, search } = await setup(t);
  assert.match($("#empty-state").textContent, /Aún no tienes tareas/);
  await add("algo");
  search("zzz");
  assert.equal($("#empty-state").hidden, false);
  assert.match($("#empty-state").textContent, /Ninguna tarea coincide con los filtros/);
});

test("Limpiar filtros solo aparece con filtros activos, los restablece y enfoca la búsqueda", async (t) => {
  const { $, doc, add, search, filterPriority, click } = await setup(t);
  await add("a", "low");
  assert.equal($("#clear-filters").hidden, true);
  search("zzz");
  filterPriority("high");
  await click($('[data-filter="completed"]'));
  assert.equal($("#clear-filters").hidden, false);
  await click($("#clear-filters"));
  assert.equal($("#clear-filters").hidden, true);
  assert.equal($("#search-input").value, "");
  assert.equal($("#filter-priority").value, "all");
  assert.equal($('[data-filter="all"]').getAttribute("aria-pressed"), "true");
  assert.equal(doc.activeElement, $("#search-input"));
});

test("los filtros no se guardan ni en el servidor: otra pestaña empieza sin filtros", async (t) => {
  const first = await setup(t);
  await first.add("a");
  first.search("a");
  const second = await setup(t, { server: first.server });
  assert.equal(second.$("#search-input").value, "");
  assert.equal(second.titles().length, 1);
});

test("la búsqueda y el filtro tienen región y etiquetas accesibles", async (t) => {
  const { $ } = await setup(t);
  assert.ok($('[role="search"]'));
  assert.ok($('label[for="search-input"]'));
  assert.ok($('label[for="filter-priority"]'));
  assert.equal($("#results-count").getAttribute("aria-live"), "polite");
});

// ================================================================ edición de tareas
test("Editar abre el editor con los valores actuales y enfoca el título", async (t) => {
  const { $, $$, doc, add, click } = await setup(t);
  await add("Original", "high");
  await click($(".task-edit"));
  assert.equal($$(".task-editing").length, 1);
  assert.equal($(".edit-title").value, "Original");
  assert.equal($(".edit-priority").value, "high");
  assert.equal(doc.activeElement, $(".edit-title"));
});

test("guardar la edición cambia título y prioridad, cierra el editor, devuelve el foco y persiste en el servidor", async (t) => {
  const { $, doc, add, click, submitEdit, titles, server } = await setup(t);
  await add("Original", "low");
  await click($(".task-edit"));
  $(".edit-title").value = "  Editada   ";
  $(".edit-priority").value = "high";
  await submitEdit();
  assert.deepEqual(titles(), ["Editada"]);
  assert.equal($(".task-priority").textContent, "Alta");
  assert.equal(doc.querySelector(".task-editing"), null);
  assert.equal(doc.activeElement, $(".task-edit"));

  const again = await setup(t, { server });
  assert.deepEqual(again.titles(), ["Editada"]);
});

test("guardar con el título vacío muestra el error DENTRO del editor y no cambia nada", async (t) => {
  const { $, doc, add, click, submitEdit, titles } = await setup(t);
  await add("Original");
  await click($(".task-edit"));
  $(".edit-title").value = "   ";
  await submitEdit();
  assert.ok($(".task-editing"), "el editor sigue abierto");
  assert.equal($(".edit-error").hidden, false);
  assert.equal($(".edit-error").textContent, "La descripción no puede estar vacía.");
  assert.equal($(".edit-error").getAttribute("role"), "alert");
  assert.equal($(".edit-title").getAttribute("aria-invalid"), "true");
  assert.equal(doc.activeElement, $(".edit-title"));
  await click($(".edit-cancel"));
  assert.deepEqual(titles(), ["Original"]);
});

test("Cancelar descarta los cambios y devuelve el foco al botón Editar", async (t) => {
  const { $, doc, add, click, titles } = await setup(t);
  await add("Original");
  await click($(".task-edit"));
  $(".edit-title").value = "Cambio descartado";
  await click($(".edit-cancel"));
  assert.deepEqual(titles(), ["Original"]);
  assert.equal(doc.activeElement, $(".task-edit"));
});

test("la tecla Escape cancela la edición", async (t) => {
  const { $, doc, add, click, key, titles } = await setup(t);
  await add("Original");
  await click($(".task-edit"));
  $(".edit-title").value = "Cambio descartado";
  key($(".edit-title"), "Escape");
  assert.equal(doc.querySelector(".task-editing"), null);
  assert.deepEqual(titles(), ["Original"]);
  assert.equal(doc.activeElement, $(".task-edit"));
});

test("otras teclas no cancelan la edición", async (t) => {
  const { $, add, click, key } = await setup(t);
  await add("Original");
  await click($(".task-edit"));
  key($(".edit-title"), "a");
  key($(".edit-title"), "Enter");
  assert.ok($(".task-editing"));
});

test("solo se edita una tarea a la vez: abrir otra cierra la anterior", async (t) => {
  const { $$, add, click } = await setup(t);
  await add("a");
  await add("b");
  await click($$(".task-edit")[0]);
  await click($$(".task-edit")[0]);
  assert.equal($$(".task-editing").length, 1);
});

test("cambiar la búsqueda cierra el editor", async (t) => {
  const { $$, $, add, click, search } = await setup(t);
  await add("a");
  await click($(".task-edit"));
  search("a");
  assert.equal($$(".task-editing").length, 0);
});

test("SEGURIDAD: editar una tarea con HTML lo trata siempre como texto", async (t) => {
  const { $, $$, doc, add, click, submitEdit } = await setup(t);
  await add("<b>negrita</b>");
  await click($(".task-edit"));
  assert.equal($(".edit-title").value, "<b>negrita</b>");
  $(".edit-title").value = '<img src=x onerror="window.__pwned = true">';
  await submitEdit();
  assert.equal($(".task-title").textContent, '<img src=x onerror="window.__pwned = true">');
  assert.equal($$(".task img").length, 0);
  assert.equal(doc.defaultView.__pwned, undefined);
});

test("si tras guardar la tarea deja de cumplir el filtro, desaparece sin errores", async (t) => {
  const { $, add, click, filterPriority, submitEdit, titles } = await setup(t);
  await add("alta", "high");
  await add("baja", "low");
  filterPriority("high");
  await click($(".task-edit"));
  $(".edit-priority").value = "low";
  await submitEdit();
  assert.deepEqual(titles(), []);
});

test("el editor tiene etiquetas que envuelven a sus campos y el botón Editar un nombre accesible", async (t) => {
  const { $, $$, add, click } = await setup(t);
  await add("Pagar luz");
  assert.equal($(".task-edit").getAttribute("aria-label"), "Editar: Pagar luz");
  await click($(".task-edit"));
  const labels = $$(".task-editing label").map((l) => l.textContent.replace(/\s+/g, " ").trim());
  assert.ok(labels.some((text) => text.startsWith("Descripción")));
  assert.ok(labels.some((text) => text.startsWith("Prioridad")));
  assert.notEqual($(".edit-title").closest("label"), null);
});

// ================================================================ estados de red: carga, éxito y error
test("ESTADO CARGANDO: mientras llega la lista se ve el indicador, la lista está ocupada y no se muestra 'sin tareas'", async (t) => {
  const net = controllableFetch();
  net.holdNext = true;
  const { $, app, settle } = await setup(t, { net, waitReady: false });
  await tick();
  assert.equal($("#network-status").hidden, false);
  assert.equal($("#network-status-text").textContent, "Cargando tareas…");
  assert.equal($("#task-list").getAttribute("aria-busy"), "true");
  assert.equal($("#empty-state").hidden, true, "todavía no sabemos si hay tareas");
  assert.equal($("#network-error").hidden, true);
  net.release();
  await app.ready;
  await settle();
  assert.equal($("#network-status").hidden, true);
  assert.equal($("#task-list").getAttribute("aria-busy"), "false");
  assert.equal($("#empty-state").hidden, false, "ahora sí: no hay tareas");
});

test("ESTADO ÉXITO: tras cargar, la lista y las estadísticas reflejan lo que dice el servidor", async (t) => {
  const service = createTaskService();
  service.crearTarea({ title: "Del servidor", priority: "high" });
  const { titles, stats, $ } = await setup(t, { taskService: service });
  assert.deepEqual(titles(), ["Del servidor"]);
  assert.deepEqual(stats(), ["1", "1", "0", "0%"]);
  assert.equal($("#network-error").hidden, true);
});

test("ESTADO ERROR (carga): sin conexión se avisa, se ofrece Reintentar y al volver la red funciona", async (t) => {
  const net = controllableFetch();
  net.down = true;
  const { $, titles, settle, click } = await setup(t, { net });
  assert.equal($("#network-error").hidden, false);
  assert.match($("#network-error-message").textContent, /No se pudo conectar con el servidor/);
  assert.equal($("#retry-wrapper").hidden, false, "un fallo de red es reintentable");
  assert.equal($("#empty-state").hidden, true, "no se dice 'no tienes tareas' si ni siquiera se pudo preguntar");
  assert.equal($("#network-status").hidden, true);

  net.down = false;
  await click($("#retry-load"));
  await settle();
  assert.equal($("#network-error").hidden, true);
  assert.deepEqual(titles(), []);
  assert.equal($("#empty-state").hidden, false);
});

test("ESTADO ERROR (500 del servidor): mensaje genérico, nunca el detalle técnico, y servidor y página siguen vivos", async (t) => {
  const service = createTaskService();
  service.obtenerTodas = () => {
    throw new Error("ECONNREFUSED postgres://admin:S3CRET@db:5432");
  };
  const { $ } = await setup(t, { taskService: service });
  assert.equal($("#network-error").hidden, false);
  const text = $("#network-error-message").textContent;
  assert.match(text, /problema/);
  assert.ok(!text.includes("S3CRET") && !text.includes("postgres") && !text.includes("ECONNREFUSED"));
  assert.equal($("#retry-wrapper").hidden, false);
});

test("ESTADO ERROR (400 del servidor): se muestra su mensaje, sin botón Reintentar (repetirlo no lo arregla)", async (t) => {
  const net = controllableFetch();
  net.override = (_url, init) =>
    init.method === "POST" ? new Response(JSON.stringify({ error: { code: "VALIDATION_ERROR", message: "Los datos enviados no son válidos." } }), { status: 400, headers: { "Content-Type": "application/json" } }) : undefined;
  const { $, add, titles } = await setup(t, { net });
  await add("algo");
  assert.equal($("#network-error").hidden, false);
  assert.equal($("#network-error-message").textContent, "Los datos enviados no son válidos.");
  assert.equal($("#retry-wrapper").hidden, true);
  assert.deepEqual(titles(), []);
});

test("si crear falla, el texto escrito NO se pierde y el aviso se puede cerrar", async (t) => {
  const service = createTaskService();
  service.crearTarea = () => {
    throw new Error("fallo interno");
  };
  const { $, add, click } = await setup(t, { taskService: service });
  await add("No quiero perder esto");
  assert.equal($("#network-error").hidden, false);
  assert.equal($("#task-input").value, "No quiero perder esto", "el usuario puede reintentar sin reescribir");
  await click($("#dismiss-error"));
  assert.equal($("#network-error").hidden, true);
});

test("mientras se espera al servidor: botón de enviar desactivado, aviso 'Guardando…' y un doble envío no duplica la tarea", async (t) => {
  const net = controllableFetch();
  const { $, add, app, settle, titles } = await setup(t, { net });
  net.holdNext = true;
  $("#task-input").value = "Solo una vez";
  $("#task-form").requestSubmit();
  await tick();
  assert.equal($("#task-submit").disabled, true);
  assert.equal($("#network-status").hidden, false);
  assert.equal($("#network-status-text").textContent, "Guardando cambios…");
  assert.equal($("#task-list").getAttribute("aria-busy"), "true");
  // Un segundo envío mientras tanto no hace nada (el botón está desactivado)
  $("#task-form").requestSubmit();
  await tick();
  net.release();
  await app.store.idle();
  await settle();
  assert.equal($("#task-submit").disabled, false);
  assert.equal($("#network-status").hidden, true);
  assert.deepEqual(titles(), ["Solo una vez"]);
  await add("otra");
  assert.equal(titles().length, 2);
});

test("completar una tarea sin conexión: se avisa y el checkbox vuelve a su estado real", async (t) => {
  const net = controllableFetch();
  const { $, $$, add, click } = await setup(t, { net });
  await add("a");
  net.down = true;
  await click($$(".task-check")[0]);
  assert.equal($("#network-error").hidden, false);
  assert.equal($$(".task-check")[0].checked, false, "la interfaz no miente: la tarea no se completó");
  assert.equal($$(".task-title")[0].classList.contains("line-through"), false);
});

test("otra pestaña borró la tarea: al completarla se avisa y la lista se resincroniza", async (t) => {
  const first = await setup(t);
  await first.add("compartida");
  const second = await setup(t, { server: first.server });
  await second.click(second.$(".task-delete")); // la borra la segunda pestaña
  await first.click(first.$(".task-check")); // la primera aún la ve y la intenta completar
  assert.equal(first.$("#network-error").hidden, false);
  assert.match(first.$("#network-error-message").textContent, /ya no existe/);
  assert.deepEqual(first.titles(), [], "la lista se resincronizó");
});

test("eliminar sin conexión conserva la tarea y avisa", async (t) => {
  const net = controllableFetch();
  const { $, $$, add, click, titles } = await setup(t, { net });
  await add("no me borres");
  net.down = true;
  await click($$(".task-delete")[0]);
  assert.deepEqual(titles(), ["no me borres"]);
  assert.equal($("#network-error").hidden, false);
});

test("el error de un intento anterior desaparece en cuanto una operación nueva sale bien", async (t) => {
  const net = controllableFetch();
  const { $, add } = await setup(t, { net });
  net.down = true;
  await add("primero");
  assert.equal($("#network-error").hidden, false);
  net.down = false;
  await add("segundo");
  assert.equal($("#network-error").hidden, true);
});

test("una respuesta de la API que no es una lista se trata como error (la red no es de fiar)", async (t) => {
  const net = controllableFetch();
  net.override = (url, init) => (init.method === "GET" && url.endsWith("/tasks") ? new Response(JSON.stringify({ oops: true }), { status: 200, headers: { "Content-Type": "application/json" } }) : undefined);
  const { $, titles } = await setup(t, { net });
  assert.equal($("#network-error").hidden, false);
  assert.match($("#network-error-message").textContent, /no se entiende/);
  assert.deepEqual(titles(), []);
});

test("las peticiones salen con los verbos HTTP correctos contra los recursos correctos", async (t) => {
  const { $, $$, add, click, net, submitEdit } = await setup(t);
  net.calls.length = 0;
  await add("a");
  await click($$(".task-check")[0]);
  await click($(".task-edit"));
  $(".edit-title").value = "b";
  await submitEdit();
  await click($("#clear-completed"));
  await add("c"); // la anterior se borró con "Borrar completadas"
  await click($$(".task-delete")[0]);
  const verbs = net.calls.map(([method, url]) => `${method} ${new URL(url).pathname}`);
  assert.match(verbs[0], /^POST \/api\/v1\/tasks$/);
  assert.match(verbs[1], /^PATCH \/api\/v1\/tasks\/[0-9a-f-]{36}$/);
  assert.match(verbs[2], /^PATCH \/api\/v1\/tasks\/[0-9a-f-]{36}$/);
  assert.equal(verbs[3], "DELETE /api/v1/tasks");
  assert.equal(verbs[4], "POST /api/v1/tasks");
  assert.match(verbs[5], /^DELETE \/api\/v1\/tasks\/[0-9a-f-]{36}$/);
});
