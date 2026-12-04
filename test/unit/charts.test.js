// Gráficos del panel: escalas, barras, líneas, columnas, tabla y tooltip (jsdom, sin red).
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { columnChart, createTooltip, emptyNote, hBars, legend, lineChart, niceScale, segmentedBar, tableView } from "../../public/js/dashboard/charts.js";
import { formatSpan, localDay } from "../../public/js/domain/tasks.js";

function setup() {
  const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true });
  const doc = dom.window.document;
  return { dom, doc, tip: createTooltip(doc) };
}
const fire = (dom, target, type, init = {}) => target.dispatchEvent(new dom.window.MouseEvent(type, { bubbles: true, ...init }));

test("niceScale redondea a cifras limpias y nunca se queda corto", () => {
  assert.deepEqual(niceScale(6), { step: 2, max: 6 });
  assert.deepEqual(niceScale(9), { step: 2.5, max: 10 });
  assert.deepEqual(niceScale(9, 4, true), { step: 5, max: 10 }, "con enteros no hay 2,5");
  assert.deepEqual(niceScale(1, 4, true), { step: 1, max: 1 });
  assert.deepEqual(niceScale(3, 4, true), { step: 1, max: 3 });
  for (const value of [1, 2, 3, 5, 7, 9, 11, 23, 99]) assert.ok(Number.isInteger(niceScale(value, 4, true).step), `${value}: paso entero`);
  for (const value of [0.3, 1, 3, 7, 9, 10, 23, 99, 101, 1234]) {
    const { max, step } = niceScale(value);
    assert.ok(max >= value, `${value} cabe en ${max}`);
    assert.ok(step > 0);
    assert.ok(Math.abs(max / step - Math.round(max / step)) < 1e-9, "el máximo es múltiplo del paso");
  }
  assert.ok(niceScale(0).max > 0, "con 0 sigue habiendo escala");
});

test("segmentedBar: bloques proporcionales, porcentaje solo si cabe, nombre accesible y tooltip por bloque", () => {
  const { dom, doc, tip } = setup();
  const bar = segmentedBar(doc, tip, [{ name: "Por hacer", value: 1, color: "todo" }, { name: "Hecha", value: 9, color: "done", icon: "✓" }, { name: "Nada", value: 0, color: "late" }], { ariaLabel: "Estado" });
  assert.equal(bar.getAttribute("role"), "img");
  assert.equal(bar.getAttribute("aria-label"), "Estado");
  const blocks = [...bar.children];
  assert.equal(blocks.length, 2, "un valor 0 no dibuja nada");
  assert.equal(blocks[0].textContent, "", "el 10 % no cabe: sin texto dentro");
  assert.equal(blocks[1].textContent, "✓ 90 %");
  assert.equal(blocks[1].style.flexGrow, "9");
  assert.equal(blocks[1].getAttribute("aria-label"), "Hecha: 9 tareas (90 %)");
  assert.equal(blocks[1].tabIndex, 0);
  fire(dom, blocks[1], "pointermove", { clientX: 10, clientY: 10 });
  assert.equal(tip.element.classList.contains("hidden"), false);
  assert.match(tip.element.textContent, /Hecha/);
  assert.match(tip.element.textContent, /9 · 90 %/);
  fire(dom, blocks[1], "pointerleave");
  assert.equal(tip.element.classList.contains("hidden"), true);
});

test("hBars: barras alineadas con el valor en una columna, anchos relativos al mayor y nombre como texto", () => {
  const { doc, tip } = setup();
  const payload = "<img src=x onerror=__x=1>";
  const list = hBars(doc, tip, [
    { name: payload, value: 10, color: "accent", text: "10 de 10", rows: [] },
    { name: "b", value: 5, color: "accent", text: "5 de 8", rows: [] },
    { name: "c", value: 0, color: "accent", text: "0", rows: [] },
  ]);
  const rows = [...list.children];
  assert.equal(rows.length, 3);
  assert.equal(doc.querySelectorAll("img").length, 0);
  assert.equal(rows[0].querySelector("span").textContent, payload);
  const widths = rows.map((row) => row.querySelector("div div").style.width);
  assert.deepEqual(widths, ["100%", "50%", "2%"], "el mínimo visible es 2 %");
  assert.equal(rows[1].getAttribute("aria-label"), "b: 5 de 8");
});

test("lineChart: líneas, leyenda aparte, etiquetas directas y cursor que sigue al ratón y al teclado", () => {
  const { dom, doc, tip } = setup();
  const chart = lineChart(doc, tip, {
    labels: ["1/1", "8/1", "15/1"],
    titles: ["Semana A", "Semana B", "Semana C"],
    series: [
      { name: "Creadas", values: [1, 4, 6], color: "created" },
      { name: "Completadas", values: [0, 2, 1], color: "done" },
    ],
    ariaLabel: "Tendencia",
  });
  const svg = chart.querySelector("svg");
  assert.equal(svg.getAttribute("role"), "img");
  assert.equal(chart.querySelectorAll("path").length, 2, "una línea por serie");
  assert.equal(chart.querySelector("path").getAttribute("stroke-width"), "2");
  assert.ok([...chart.querySelectorAll("text")].some((t) => t.textContent === "Creadas"), "etiqueta directa al final");
  const hit = chart.querySelector("rect[tabindex]");
  // jsdom no calcula el diseño: el ancho es 0 y el gráfico usa la escala 1 (px = clientX)
  fire(dom, hit, "pointermove", { clientX: 40 + 560 / 2, clientY: 50 }); // el centro del trazado: semana B
  assert.match(tip.element.textContent, /Semana B/);
  assert.match(tip.element.textContent, /4/);
  assert.match(tip.element.textContent, /Creadas/);
  assert.match(tip.element.textContent, /Completadas/);
  assert.notEqual(chart.querySelector("line[visibility='visible']"), null, "el cursor está visible");
  // Más allá de la mitad entre B y C, el cursor se queda con la semana MÁS CERCANA (C), no con la anterior
  fire(dom, hit, "pointermove", { clientX: 438, clientY: 50 });
  assert.match(tip.element.textContent, /Semana C/);
  fire(dom, hit, "pointermove", { clientX: 320, clientY: 50 });
  assert.match(tip.element.textContent, /Semana B/);
  hit.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
  assert.match(tip.element.textContent, /Semana C/);
  hit.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true }));
  hit.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true }));
  hit.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true }));
  assert.match(tip.element.textContent, /Semana A/, "no se sale por la izquierda");
  hit.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  fire(dom, hit, "pointerleave");
  assert.equal(tip.element.classList.contains("hidden"), true);
  assert.equal(chart.querySelector("line[visibility='visible']"), null);
});

test("lineChart: si dos series acaban juntas no hay etiquetas directas (mandan la leyenda y el tooltip)", () => {
  const { doc, tip } = setup();
  const chart = lineChart(doc, tip, {
    labels: ["a", "b"],
    titles: ["A", "B"],
    series: [
      { name: "Creadas", values: [1, 5], color: "created" },
      { name: "Completadas", values: [1, 5], color: "done" },
    ],
    ariaLabel: "x",
  });
  assert.equal([...chart.querySelectorAll("text")].some((t) => t.textContent === "Creadas"), false);
});

test("lineChart con un solo punto y todo a cero no rompe", () => {
  const { doc, tip } = setup();
  const chart = lineChart(doc, tip, { labels: ["a"], titles: ["A"], series: [{ name: "S", values: [0], color: "done" }], ariaLabel: "x" });
  assert.equal(chart.querySelectorAll("path").length, 1);
});

test("columnChart: columnas de ≤ 24 px con base recta, zona de contacto por semana y tooltip", () => {
  const { dom, doc, tip } = setup();
  const chart = columnChart(doc, tip, {
    labels: ["a", "b", "c"],
    titles: ["Semana A", "Semana B", "Semana C"],
    values: [0, 30, 60],
    color: "accent",
    seriesName: "Tiempo",
    ariaLabel: "Tiempo",
    tick: (n) => `${n} min`,
    format: (n) => `${n} minutos`,
  });
  assert.equal(chart.querySelectorAll("path").length, 2, "el valor 0 no dibuja columna");
  const hits = [...chart.querySelectorAll("rect[tabindex]")];
  assert.equal(hits.length, 3);
  assert.equal(hits[2].getAttribute("aria-label"), "Semana C: 60 minutos");
  fire(dom, hits[1], "pointermove", { clientX: 100, clientY: 100 });
  assert.match(tip.element.textContent, /Semana B/);
  assert.match(tip.element.textContent, /30 minutos/);
  const d = chart.querySelector("path").getAttribute("d");
  assert.match(d, /^M[\d.]+ [\d.]+ V/, "parte de la línea de base");
  assert.ok([...chart.querySelectorAll("text")].some((t) => t.textContent === "0 min"));
});

test("tableView: tabla accesible con cabeceras, y los textos entran como texto", () => {
  const { doc } = setup();
  const view = tableView(doc, ["Semana", "Valor"], [["<b>x</b>", "1"]]);
  assert.equal(view.tagName, "DETAILS");
  assert.equal(view.querySelector("summary").textContent, "Ver como tabla");
  assert.equal(view.querySelectorAll("th").length, 3, "2 cabeceras + la primera celda de la fila");
  assert.equal(view.querySelector("tbody th").textContent, "<b>x</b>");
  assert.equal(view.querySelector("b"), null);
});

test("legend con y sin valores, y emptyNote", () => {
  const { doc } = setup();
  const list = legend(doc, [{ name: "A", value: "3", color: "done" }, { name: "B", color: "created", line: true }]);
  assert.deepEqual([...list.children].map((li) => li.textContent), ["A3", "B"]);
  assert.equal(emptyNote(doc, "Nada").textContent, "Nada");
});

test("el tooltip se coloca dentro de la ventana y se oculta", () => {
  const { doc, tip } = setup();
  tip.show(100000, 20, "T", [{ color: "done", name: "n", value: "1" }]);
  assert.ok(Number.parseInt(tip.element.style.left, 10) < 1100, "no se sale por la derecha");
  tip.hide();
  assert.equal(tip.element.classList.contains("hidden"), true);
  assert.equal(doc.getElementById("viz-tooltip"), tip.element);
});

test("formatSpan: segundos, minutos, horas y días; null es «—»", () => {
  assert.equal(formatSpan(null), "—");
  assert.equal(formatSpan(0), "0 s");
  assert.equal(formatSpan(45_000), "45 s");
  assert.equal(formatSpan(60_000), "1 min");
  assert.equal(formatSpan(59 * 60_000), "59 min");
  assert.equal(formatSpan(3_600_000), "1 h");
  assert.equal(formatSpan(5.5 * 3_600_000), "5 h 30 min");
  assert.equal(formatSpan(47 * 3_600_000), "47 h");
  assert.equal(formatSpan(48 * 3_600_000), "2 d");
  assert.equal(formatSpan(52 * 3_600_000), "2 d 4 h");
  assert.equal(formatSpan(-5), "0 s");
});

test("localDay usa el calendario local", () => {
  const date = new Date(2026, 11, 4, 23, 30); // 4 de diciembre, 23:30 hora local
  assert.equal(localDay(date.getTime()), "2026-12-04");
  assert.equal(localDay(new Date(2027, 0, 1, 0, 5).getTime()), "2027-01-01");
});

test("lineChart: al enfocar con el teclado se muestra el último punto", () => {
  const { dom, doc, tip } = setup();
  const chart = lineChart(doc, tip, { labels: ["a", "b"], titles: ["Semana A", "Semana B"], series: [{ name: "S", values: [1, 5], color: "done" }], ariaLabel: "x" });
  chart.querySelector("rect[tabindex]").dispatchEvent(new dom.window.FocusEvent("focus"));
  assert.match(tip.element.textContent, /Semana B/);
  chart.querySelector("rect[tabindex]").dispatchEvent(new dom.window.FocusEvent("blur"));
  assert.equal(tip.element.classList.contains("hidden"), true);
});
