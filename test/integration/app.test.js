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
    search(text) {
      $("#search-input").value = text;
      $("#search-input").dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    },
    filterPriority(value) {
      $("#filter-priority").value = value;
      $("#filter-priority").dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    },
    key(element, key) {
      element.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    },
    submitEdit() {
      $(".task-edit-form").requestSubmit();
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

test("Exportar JSON descarga todas las tareas, también las ocultas por el filtro", async (t) => {
  const { dom, $, add } = setup(t);
  add("Comprar pan", "low");
  add("Estudiar", "high");
  $(".task-check").click();
  $('[data-filter="pending"]').click();

  const win = dom.window;
  /** @type {Map<string, Blob>} */
  const blobs = new Map();
  let n = 0;
  win.URL.createObjectURL = (blob) => {
    const url = `blob:http://localhost/${++n}`;
    blobs.set(url, blob);
    return url;
  };
  win.URL.revokeObjectURL = () => {};
  /** @type {{ href: string, download: string } | undefined} */
  let clicked;
  const proto = win.HTMLAnchorElement.prototype;
  const originalClick = proto.click;
  proto.click = function () {
    clicked = { href: this.getAttribute("href") ?? this.href, download: this.download };
  };
  t.after(() => {
    proto.click = originalClick;
  });

  $("#export-json").click();
  assert.ok(clicked, "el botón no inició la descarga");
  assert.equal(clicked.download, "tasks.json");
  const blob = blobs.get(clicked.href);
  assert.ok(blob, "no se creó el archivo");
  const text = await new Promise((resolve, reject) => {
    const reader = new win.FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
  const data = JSON.parse(text);
  assert.deepEqual(
    data.map((task) => ({ title: task.title, priority: task.priority, completed: task.completed })),
    [
      { title: "Estudiar", priority: "high", completed: true },
      { title: "Comprar pan", priority: "low", completed: false },
    ]
  );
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

// ================================================================ búsqueda y filtro por prioridad
function seed(t) {
  const s = setup(t);
  s.add("Comprar pan", "low");
  s.add("Estudiar Árbol binario", "high");
  s.add("Pagar la luz", "high");
  s.add("Llamar al médico", "medium");
  s.$$(".task-check").find((c) => c.getAttribute("aria-label") === "Completar: Pagar la luz").click();
  return s;
}

test("la búsqueda filtra al escribir, sin distinguir tildes ni mayúsculas", (t) => {
  const { search, titles } = seed(t);
  search("ARBOL");
  assert.deepEqual(titles(), ["Estudiar Árbol binario"]);
  search("medico");
  assert.deepEqual(titles(), ["Llamar al médico"]);
  search("");
  assert.equal(titles().length, 4);
});

test("el filtro por prioridad muestra solo esa prioridad", (t) => {
  const { filterPriority, titles } = seed(t);
  filterPriority("high");
  assert.deepEqual(titles().sort(), ["Estudiar Árbol binario", "Pagar la luz"]);
  filterPriority("all");
  assert.equal(titles().length, 4);
});

test("estado + prioridad + búsqueda se combinan y el contador lo refleja", (t) => {
  const { $, $$, search, filterPriority, titles } = seed(t);
  assert.equal($("#results-count").textContent, "Mostrando 4 de 4 tareas");
  filterPriority("high");
  $('[data-filter="pending"]').click();
  assert.deepEqual(titles(), ["Estudiar Árbol binario"]);
  assert.equal($("#results-count").textContent, "Mostrando 1 de 4 tareas");
  search("luz");
  assert.equal($$(".task").length, 0);
  assert.equal($("#results-count").textContent, "Mostrando 0 de 4 tareas");
});

test("el contador usa el singular con una sola tarea y desaparece sin tareas", (t) => {
  const { $, add } = setup(t);
  assert.equal($("#results-count").textContent, "");
  add("única");
  assert.equal($("#results-count").textContent, "Mostrando 1 de 1 tarea");
});

test("el mensaje de lista vacía distingue sin tareas de sin coincidencias", (t) => {
  const { $, add, search } = setup(t);
  assert.match($("#empty-state").textContent, /Aún no tienes tareas/);
  add("algo");
  search("zzz");
  assert.equal($("#empty-state").hidden, false);
  assert.match($("#empty-state").textContent, /Ninguna tarea coincide con los filtros/);
});

test("Limpiar filtros solo aparece con filtros activos, los restablece y enfoca la búsqueda", (t) => {
  const { $, doc, add, search, filterPriority } = setup(t);
  add("a", "low");
  assert.equal($("#clear-filters").hidden, true);
  search("zzz");
  filterPriority("high");
  $('[data-filter="completed"]').click();
  assert.equal($("#clear-filters").hidden, false);
  $("#clear-filters").click();
  assert.equal($("#clear-filters").hidden, true);
  assert.equal($("#search-input").value, "");
  assert.equal($("#filter-priority").value, "all");
  assert.equal($('[data-filter="all"]').getAttribute("aria-pressed"), "true");
  assert.equal(doc.activeElement, $("#search-input"));
});

test("los filtros no se guardan: al reabrir la app empieza sin filtros", (t) => {
  const backend = memoryBackend();
  const first = setup(t, { backend });
  first.add("a");
  first.search("a");
  const second = setup(t, { backend });
  assert.equal(second.$("#search-input").value, "");
  assert.equal(second.titles().length, 1);
});

test("la búsqueda y el filtro tienen región y etiquetas accesibles", (t) => {
  const { $ } = setup(t);
  assert.ok($('[role="search"]'));
  assert.ok($('label[for="search-input"]'));
  assert.ok($('label[for="filter-priority"]'));
  assert.equal($("#results-count").getAttribute("aria-live"), "polite");
});

// ================================================================ edición de tareas
test("Editar abre el editor con los valores actuales y enfoca el título", (t) => {
  const { $, $$, doc, add } = setup(t);
  add("Original", "high");
  $(".task-edit").click();
  assert.equal($$(".task-editing").length, 1);
  assert.equal($(".edit-title").value, "Original");
  assert.equal($(".edit-priority").value, "high");
  assert.equal(doc.activeElement, $(".edit-title"));
});

test("guardar la edición cambia título y prioridad, cierra el editor, devuelve el foco y persiste", (t) => {
  const backend = memoryBackend();
  const { $, doc, add, submitEdit, titles } = setup(t, { backend });
  add("Original", "low");
  $(".task-edit").click();
  $(".edit-title").value = "  Editada   ";
  $(".edit-priority").value = "high";
  submitEdit();
  assert.deepEqual(titles(), ["Editada"]);
  assert.equal($(".task-priority").textContent, "Alta");
  assert.equal(doc.querySelector(".task-editing"), null);
  assert.equal(doc.activeElement, $(".task-edit"));

  const again = setup(t, { backend });
  assert.deepEqual(again.titles(), ["Editada"]);
});

test("guardar con el título vacío muestra el error DENTRO del editor y no cambia nada", (t) => {
  const { $, doc, add, submitEdit, titles } = setup(t);
  add("Original");
  $(".task-edit").click();
  $(".edit-title").value = "   ";
  submitEdit();
  assert.ok($(".task-editing"), "el editor sigue abierto");
  assert.equal($(".edit-error").hidden, false);
  assert.equal($(".edit-error").textContent, "La descripción no puede estar vacía.");
  assert.equal($(".edit-error").getAttribute("role"), "alert");
  assert.equal($(".edit-title").getAttribute("aria-invalid"), "true");
  assert.equal(doc.activeElement, $(".edit-title"));
  $(".edit-cancel").click();
  assert.deepEqual(titles(), ["Original"]);
});

test("Cancelar descarta los cambios y devuelve el foco al botón Editar", (t) => {
  const { $, doc, add, titles } = setup(t);
  add("Original");
  $(".task-edit").click();
  $(".edit-title").value = "Cambio descartado";
  $(".edit-cancel").click();
  assert.deepEqual(titles(), ["Original"]);
  assert.equal(doc.activeElement, $(".task-edit"));
});

test("la tecla Escape cancela la edición", (t) => {
  const { $, doc, add, key, titles } = setup(t);
  add("Original");
  $(".task-edit").click();
  $(".edit-title").value = "Cambio descartado";
  key($(".edit-title"), "Escape");
  assert.equal(doc.querySelector(".task-editing"), null);
  assert.deepEqual(titles(), ["Original"]);
  assert.equal(doc.activeElement, $(".task-edit"));
});

test("otras teclas no cancelan la edición", (t) => {
  const { $, add, key } = setup(t);
  add("Original");
  $(".task-edit").click();
  key($(".edit-title"), "a");
  key($(".edit-title"), "Enter");
  assert.ok($(".task-editing"));
});

test("solo se edita una tarea a la vez: abrir otra cierra la anterior", (t) => {
  const { $$, add } = setup(t);
  add("a");
  add("b");
  $$(".task-edit")[0].click();
  $$(".task-edit")[0].click();
  assert.equal($$(".task-editing").length, 1);
});

test("cambiar la búsqueda cierra el editor", (t) => {
  const { $$, $, add, search } = setup(t);
  add("a");
  $(".task-edit").click();
  search("a");
  assert.equal($$(".task-editing").length, 0);
});

test("SEGURIDAD: editar una tarea con HTML lo trata siempre como texto", (t) => {
  const { $, $$, doc, add, submitEdit } = setup(t);
  add("<b>negrita</b>");
  $(".task-edit").click();
  assert.equal($(".edit-title").value, "<b>negrita</b>");
  $(".edit-title").value = '<img src=x onerror="window.__pwned = true">';
  submitEdit();
  assert.equal($(".task-title").textContent, '<img src=x onerror="window.__pwned = true">');
  assert.equal($$(".task img").length, 0);
  assert.equal(doc.defaultView.__pwned, undefined);
});

test("si tras guardar la tarea deja de cumplir el filtro, desaparece sin errores", (t) => {
  const { $, add, filterPriority, submitEdit, titles } = setup(t);
  add("alta", "high");
  add("baja", "low");
  filterPriority("high");
  $(".task-edit").click();
  $(".edit-priority").value = "low";
  assert.doesNotThrow(() => submitEdit());
  assert.deepEqual(titles(), []);
});

test("el editor tiene etiquetas que envuelven a sus campos y el botón Editar un nombre accesible", (t) => {
  const { $, $$, add } = setup(t);
  add("Pagar luz");
  assert.equal($(".task-edit").getAttribute("aria-label"), "Editar: Pagar luz");
  $(".task-edit").click();
  const labels = $$(".task-editing label").map((l) => l.textContent.replace(/\s+/g, " ").trim());
  assert.ok(labels.some((text) => text.startsWith("Descripción")));
  assert.ok(labels.some((text) => text.startsWith("Prioridad")));
  assert.notEqual($(".edit-title").closest("label"), null);
});
