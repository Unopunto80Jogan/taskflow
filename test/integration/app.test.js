// Tests de integración: el index.html REAL + app.js completo sobre jsdom, manejado como un usuario.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { initApp } from "../../public/js/app.js";
import { STORAGE_KEY, createStorage } from "../../public/js/infra/storage.js";

const HTML = readFileSync("public/index.html", "utf8");

function memoryBackend(initial = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, String(v)), data };
}

/** Monta la aplicación en un documento nuevo. */
function setup(t, { backend = memoryBackend() } = {}) {
  const dom = new JSDOM(HTML, { pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const doc = dom.window.document;
  let n = 0;
  const app = initApp({ document: doc, storage: createStorage(backend), deps: { generateId: () => `id${++n}`, now: () => 1000 + n } });
  const $ = (selector) => doc.querySelector(selector);
  const $$ = (selector) => [...doc.querySelectorAll(selector)];
  return {
    dom,
    doc,
    app,
    backend,
    $,
    $$,
    add(title, priority = "medium") {
      $("#task-input").value = title;
      $("#task-priority").value = priority;
      $("#task-form").requestSubmit();
    },
    titles: () => $$(".task-title").map((el) => el.textContent),
    stats: () => ["total", "pending", "completed", "progress"].map((k) => $(`#stat-${k}`).textContent),
  };
}

test("al arrancar muestra el estado vacío y las estadísticas a cero", (t) => {
  const { $, $$, stats } = setup(t);
  assert.equal($("#empty-state").hidden, false);
  assert.equal($$(".task").length, 0);
  assert.deepEqual(stats(), ["0", "0", "0", "0%"]);
});

test("añadir una tarea la muestra, limpia el formulario y devuelve el foco al campo", (t) => {
  const { $, $$, doc, add, stats } = setup(t);
  add("Estudiar Flexbox", "high");
  assert.equal($$(".task").length, 1);
  assert.equal($(".task-title").textContent, "Estudiar Flexbox");
  assert.equal($(".task-priority").textContent, "Alta");
  assert.equal($("#task-input").value, "");
  assert.equal(doc.activeElement, $("#task-input"));
  assert.equal($("#empty-state").hidden, true);
  assert.deepEqual(stats(), ["1", "1", "0", "0%"]);
});

test("la tarea nueva aparece la primera", (t) => {
  const { add, titles } = setup(t);
  add("uno");
  add("dos");
  assert.deepEqual(titles(), ["dos", "uno"]);
});

test("un título vacío muestra el error accesible y no crea tarea", (t) => {
  const { $, $$, doc, add } = setup(t);
  add("   ");
  assert.equal($$(".task").length, 0);
  assert.equal($("#form-error").hidden, false);
  assert.equal($("#form-error").textContent, "La descripción no puede estar vacía.");
  assert.equal($("#task-input").getAttribute("aria-invalid"), "true");
  assert.equal($("#form-error").getAttribute("role"), "alert");
  assert.equal(doc.activeElement, $("#task-input"));
});

test("el error desaparece al añadir una tarea válida", (t) => {
  const { $, add } = setup(t);
  add("");
  add("ya sí");
  assert.equal($("#form-error").hidden, true);
  assert.equal($("#task-input").hasAttribute("aria-invalid"), false);
});

test("un título de más de 120 caracteres se rechaza con mensaje claro", (t) => {
  const { $, $$, add } = setup(t);
  add("a".repeat(121));
  assert.equal($$(".task").length, 0);
  assert.match($("#form-error").textContent, /120/);
});

test("completar una tarea la tacha, actualiza estadísticas y CONSERVA el foco en su checkbox", (t) => {
  const { $$, doc, add, stats } = setup(t);
  add("a");
  add("b");
  const checkbox = $$(".task-check")[0];
  checkbox.click();
  assert.equal($$(".task-title")[0].classList.contains("line-through"), true);
  assert.deepEqual(stats(), ["2", "1", "1", "50%"]);
  assert.equal(doc.activeElement?.classList.contains("task-check"), true);
  assert.equal(doc.activeElement.closest(".task").dataset.id, $$(".task")[0].dataset.id);
  assert.equal($$(".task-check")[0].checked, true);
});

test("eliminar una tarea la quita y pasa el foco al siguiente botón Eliminar", (t) => {
  const { $$, doc, add, titles } = setup(t);
  add("a");
  add("b");
  $$(".task-delete")[0].click();
  assert.deepEqual(titles(), ["a"]);
  assert.equal(doc.activeElement, $$(".task-delete")[0]);
});

test("al eliminar la última tarea el foco vuelve al campo de texto", (t) => {
  const { $, $$, doc, add } = setup(t);
  add("sola");
  $$(".task-delete")[0].click();
  assert.equal(doc.activeElement, $("#task-input"));
  assert.equal($("#empty-state").hidden, false);
});

test("los filtros muestran solo lo que corresponde y marcan el botón activo con aria-pressed", (t) => {
  const { $, $$, add, titles } = setup(t);
  add("pendiente");
  add("hecha");
  $$(".task-check")[0].click(); // "hecha" es la primera de la lista
  $('[data-filter="completed"]').click();
  assert.deepEqual(titles(), ["hecha"]);
  assert.equal($('[data-filter="completed"]').getAttribute("aria-pressed"), "true");
  assert.equal($('[data-filter="all"]').getAttribute("aria-pressed"), "false");
  assert.equal($('[data-filter="completed"]').classList.contains("is-active"), true);
  $('[data-filter="pending"]').click();
  assert.deepEqual(titles(), ["pendiente"]);
  $('[data-filter="all"]').click();
  assert.equal(titles().length, 2);
});

test("un filtro sin resultados muestra el mensaje de lista vacía", (t) => {
  const { $, add } = setup(t);
  add("pendiente");
  $('[data-filter="completed"]').click();
  assert.equal($("#empty-state").hidden, false);
});

test("las estadísticas se calculan sobre TODAS las tareas aunque haya un filtro activo", (t) => {
  const { $, add, stats } = setup(t);
  add("a");
  add("b");
  $(".task-check").click();
  $('[data-filter="completed"]').click();
  assert.deepEqual(stats(), ["2", "1", "1", "50%"]);
});

test("Borrar completadas elimina solo las completadas", (t) => {
  const { $, add, titles } = setup(t);
  add("a");
  add("b");
  $(".task-check").click();
  $("#clear-completed").click();
  assert.deepEqual(titles(), ["a"]);
});

test("persistencia: al volver a abrir la app se recuperan las tareas guardadas", (t) => {
  const backend = memoryBackend();
  const first = setup(t, { backend });
  first.add("sobrevive", "high");
  first.$(".task-check").click();

  const second = setup(t, { backend });
  assert.deepEqual(second.titles(), ["sobrevive"]);
  assert.equal(second.$(".task-check").checked, true);
  assert.equal(second.$(".task-priority").textContent, "Alta");
});

test("datos corruptos en LocalStorage: la app arranca vacía sin lanzar", (t) => {
  const { $, titles } = setup(t, { backend: memoryBackend({ [STORAGE_KEY]: "{esto no es json" }) });
  assert.deepEqual(titles(), []);
  assert.equal($("#empty-state").hidden, false);
});

test("datos manipulados en LocalStorage: se descartan las tareas con forma incorrecta", (t) => {
  const raw = JSON.stringify([
    { id: "ok", title: "válida", completed: false, priority: "low", createdAt: 1 },
    { id: "mal", title: "<b>sin campos</b>" },
    { id: "ok", title: "id repetido", completed: false, priority: "low", createdAt: 2 },
  ]);
  const { titles } = setup(t, { backend: memoryBackend({ [STORAGE_KEY]: raw }) });
  assert.deepEqual(titles(), ["válida"]);
});

test("SEGURIDAD: el título se trata como texto, nunca como HTML (XSS)", (t) => {
  const { $, $$, doc, add } = setup(t);
  const payload = '<img src=x onerror="window.__pwned = true"><script>window.__pwned = true</script>';
  add(payload);
  assert.equal($(".task-title").textContent, payload);
  assert.equal($$(".task img").length, 0, "no debe haberse creado ningún <img>");
  assert.equal($$(".task script").length, 0, "no debe haberse creado ningún <script>");
  assert.equal(doc.defaultView.__pwned, undefined);
});

test("SEGURIDAD: un título con HTML se persiste como texto y se recupera como texto", (t) => {
  const backend = memoryBackend();
  setup(t, { backend }).add("<b>negrita</b>");
  const again = setup(t, { backend });
  assert.equal(again.$(".task-title").textContent, "<b>negrita</b>");
  assert.equal(again.$$(".task b").length, 0);
});

test("accesibilidad: cada checkbox y botón Eliminar tiene un nombre accesible con el texto de la tarea", (t) => {
  const { $, add } = setup(t);
  add("Pagar luz");
  assert.equal($(".task-check").getAttribute("aria-label"), "Completar: Pagar luz");
  assert.equal($(".task-delete").getAttribute("aria-label"), "Eliminar: Pagar luz");
});

test("solo la tarea recién creada lleva la animación de entrada", (t) => {
  const { $$, add } = setup(t);
  add("vieja");
  add("nueva");
  const [nueva, vieja] = $$(".task");
  assert.equal(nueva.classList.contains("animate-task-in"), true);
  assert.equal(vieja.classList.contains("animate-task-in"), false);
});

test("la prioridad inválida del formulario cae a medium", (t) => {
  const { $, add } = setup(t);
  $("#task-priority").insertAdjacentHTML("beforeend", '<option value="urgente">Urgente</option>');
  add("x", "urgente");
  assert.equal($(".task-priority").textContent, "Media");
});

test("el HTML real tiene los controles accesibles esperados", (t) => {
  const { $, $$ } = setup(t);
  assert.ok($('a[href="#main"]'), "enlace de salto al contenido");
  assert.ok($("main#main"));
  assert.equal($('label[for="task-input"]') !== null, true);
  assert.equal($('label[for="task-priority"]') !== null, true);
  assert.equal($("dl").getAttribute("aria-live"), "polite");
  const ids = $$("[id]").map((el) => el.id);
  assert.equal(new Set(ids).size, ids.length, "los ids deben ser únicos");
});
