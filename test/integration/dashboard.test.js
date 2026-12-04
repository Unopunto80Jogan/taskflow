// Panel de estadísticas de extremo a extremo: dashboard.html REAL en jsdom + el servidor Express REAL.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { createApiClient } from "../../public/js/api/client.js";
import { initDashboard, parseReport } from "../../public/js/dashboard/dashboard.js";
import { startTestServer } from "../server/harness.mjs";

const HTML = readFileSync("public/dashboard.html", "utf8");
const DAY = 86_400_000;
const tick = () => new Promise((resolve) => setImmediate(resolve));
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Tareas de ejemplo con historial: 1 a tiempo, 1 tardía, 1 vencida y 1 en curso con etiqueta y responsable. */
function sample(now = Date.now()) {
  return [
    { title: "A tiempo", priority: "high", status: "done", createdAt: now - 6 * DAY, completedAt: now - 4 * DAY, dueDate: isoDay(now - 2 * DAY), timeSpentMs: 30 * 60_000, labels: ["web"], assignee: "Ana" },
    { title: "Tardía", priority: "medium", status: "done", createdAt: now - 10 * DAY, completedAt: now - 3 * DAY, dueDate: isoDay(now - 6 * DAY), timeSpentMs: 90 * 60_000, labels: ["casa"] },
    { title: "Vencida", priority: "low", status: "todo", createdAt: now - 5 * DAY, dueDate: isoDay(now - 1 * DAY) },
    { title: "En curso", priority: "high", status: "in_progress", createdAt: now - 1 * DAY, labels: ["web"], assignee: "Ana", checklist: [{ text: "uno", done: true }, { text: "dos", done: false }] },
  ];
}

/** @param {import("node:test").TestContext} t @param {{ tasks?: unknown[], fetch?: typeof fetch, wait?: boolean }} [options] */
async function setup(t, { tasks = sample(), fetch: fetchFn, wait = true } = {}) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  if (tasks.length > 0) {
    const res = await fetch(`${srv.baseUrl}/api/v1/tasks/import`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tasks }) });
    assert.equal(res.status, 201);
  }
  const dom = new JSDOM(HTML, { pretendToBeVisual: true, url: srv.baseUrl });
  t.after(() => dom.window.close());
  const doc = dom.window.document;
  const calls = [];
  const api = createApiClient({
    baseUrl: `${srv.baseUrl}/api/v1`,
    fetch: (url, init) => {
      calls.push(String(url));
      return (fetchFn ?? fetch)(url, init);
    },
  });
  const dash = initDashboard({ document: doc, api });
  if (wait) await dash.ready;
  const $ = (selector) => doc.querySelector(selector);
  const $$ = (selector) => [...doc.querySelectorAll(selector)];
  return { srv, dom, doc, dash, calls, $, $$ };
}

/** Elige un filtro y espera a que termine la recarga que provoca. */
async function pick({ $, dom, dash }, selector, value) {
  $(selector).value = value;
  $(selector).dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  await tick();
  await new Promise((resolve) => setTimeout(resolve, 80));
  void dash;
}

test("la página carga y dibuja la cifra principal, los indicadores y todos los gráficos con datos reales", async (t) => {
  const { $, $$ } = await setup(t);
  assert.equal($("#hero-value").textContent, "50 %", "1 de 2 tareas con fecha límite, a tiempo");
  assert.equal($("#hero-sub").textContent, "1 de 2 tareas con fecha límite se completaron a tiempo.");
  const tiles = Object.fromEntries($$("#kpis [role=listitem]").map((box) => [box.querySelector("p").textContent.replace("▲", "").trim(), box.querySelectorAll("p")[1].textContent]));
  assert.equal(tiles.Tareas, "4");
  assert.equal(tiles.Completadas, "50 %");
  assert.equal(tiles.Vencidas, "1");
  assert.equal(tiles["Retraso medio"], "3 días");
  assert.equal(tiles["Tiempo cronometrado"], "2 h");
  assert.equal($("#overview").hidden, false);
  assert.equal($("#charts").hidden, false);
  assert.equal($("#loading").hidden, true);
  assert.equal($("#dash-root").getAttribute("aria-busy"), "false");
  assert.equal($("#dash-root").classList.contains("opacity-60"), false);
  // estado, plazos, tendencia, tiempo, ciclo, prioridad, subtareas, etiquetas, responsables y últimas completadas
  assert.equal($$("#card-status [role=img]").length, 1);
  assert.match($("#card-deadlines").textContent, /A tiempo.*Con retraso/);
  assert.match($("#card-deadlines").textContent, /Retraso medio: 3 días/);
  assert.ok($("#card-weekly svg path"), "línea de tendencia");
  assert.ok($("#card-weektime svg"), "columnas de tiempo");
  assert.match($("#card-cycle").textContent, /Mediana/);
  assert.equal($$("#card-priority li").length, 3);
  assert.match($("#card-checklist").textContent, /Hechas/);
  assert.deepEqual($$("#card-labels li span:first-child").map((s) => s.textContent), ["web", "casa"]);
  assert.deepEqual($$("#card-assignees li span:first-child").map((s) => s.textContent), ["Ana"]);
  assert.equal($$("#card-recent tbody tr").length, 2);
  assert.match($("#card-recent").textContent, /3 días de retraso/);
  assert.match($("#card-recent").textContent, /✓.*A tiempo/);
  assert.match($("#updated").textContent, /^Actualizado a las /);
});

test("cada gráfico tiene su vista de tabla y nombre accesible", async (t) => {
  const { $$ } = await setup(t);
  for (const id of ["#card-status", "#card-deadlines", "#card-weekly", "#card-weektime"]) {
    assert.ok($$(id + " details summary").some((summary) => summary.textContent === "Ver como tabla"), id);
  }
  assert.ok($$("[role=img][aria-label]").length >= 4);
});

test("sin tareas: mensajes de «sin datos» en cada tarjeta y la cifra principal en «—»", async (t) => {
  const { $, $$ } = await setup(t, { tasks: [] });
  assert.equal($("#hero-value").textContent, "—");
  assert.match($("#hero-sub").textContent, /Todavía no hay tareas completadas con fecha límite/);
  assert.match($("#card-status").textContent, /No hay tareas con estos filtros/);
  assert.match($("#card-deadlines").textContent, /Aún no hay tareas completadas con fecha límite/);
  assert.match($("#card-weekly").textContent, /Todavía no hay actividad/);
  assert.match($("#card-weektime").textContent, /Aún no hay tiempo cronometrado/);
  assert.match($("#card-cycle").textContent, /Aún no hay tareas completadas/);
  assert.match($("#card-checklist").textContent, /Ninguna tarea tiene subtareas/);
  assert.match($("#card-labels").textContent, /Ninguna tarea tiene etiquetas/);
  assert.match($("#card-assignees").textContent, /Ninguna tarea tiene responsable/);
  assert.match($("#card-recent").textContent, /Aún no hay tareas completadas/);
  assert.equal($$("svg").length, 0);
});

test("los selectores de etiqueta y responsable se rellenan con las opciones del servidor", async (t) => {
  const { $ } = await setup(t);
  assert.deepEqual([...$("#f-label").options].map((o) => o.value), ["", "casa", "web"]);
  assert.deepEqual([...$("#f-assignee").options].map((o) => o.value), ["", "Ana"]);
});

test("filtrar por prioridad recarga TODO con el mismo filtro y las opciones siguen completas", async (t) => {
  const ctx = await setup(t);
  const { $, calls } = ctx;
  await pick(ctx, "#f-priority", "high");
  assert.match(calls.at(-1), /\/stats\?priority=high$/);
  assert.equal($("#kpis [role=listitem] p:nth-child(2)").textContent, "2", "solo las 2 de prioridad alta");
  assert.equal($("#hero-value").textContent, "100 %", "la única tarea de prioridad alta con plazo se entregó a tiempo");
  assert.equal($("#f-clear").hidden, false);
  assert.deepEqual([...$("#f-label").options].map((o) => o.value), ["", "casa", "web"], "un filtro nunca esconde las opciones para quitarlo");
  assert.match($("#export-stats").getAttribute("href"), /\/stats\?priority=high$/);
});

test("filtros combinados y «Quitar filtros» los restablece", async (t) => {
  const ctx = await setup(t);
  const { $, calls } = ctx;
  await pick(ctx, "#f-label", "web");
  await pick(ctx, "#f-assignee", "Ana");
  assert.match(calls.at(-1), /label=web/);
  assert.match(calls.at(-1), /assignee=Ana/);
  assert.equal($("#kpis [role=listitem] p:nth-child(2)").textContent, "2");
  $("#f-clear").click();
  await tick();
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(calls.at(-1).endsWith("/stats"), true);
  assert.equal($("#f-label").value, "");
  assert.equal($("#f-assignee").value, "");
  assert.equal($("#f-clear").hidden, true);
  assert.equal($("#kpis [role=listitem] p:nth-child(2)").textContent, "4");
});

test("el periodo se convierte en una fecha de inicio local y el servidor la aplica", async (t) => {
  const ctx = await setup(t);
  const { $, calls } = ctx;
  await pick(ctx, "#f-period", "7");
  assert.match(calls.at(-1), /\/stats\?from=\d{4}-\d{2}-\d{2}$/);
  assert.equal($("#kpis [role=listitem] p:nth-child(2)").textContent, "3", "las de hace 10 días quedan fuera");
  await pick(ctx, "#f-period", "all");
  assert.equal(calls.at(-1).endsWith("/stats"), true);
});

test("«Actualizar» vuelve a pedir el informe", async (t) => {
  const { $, calls } = await setup(t);
  const before = calls.length;
  $("#refresh").click();
  await tick();
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(calls.length, before + 1);
});

test("un fallo de red muestra la alerta con «Reintentar», que recupera el panel", async (t) => {
  let down = true;
  const { $, dom } = await setup(t, {
    fetch: (url, init) => (down ? Promise.reject(new TypeError("fetch failed")) : fetch(url, init)),
  });
  assert.equal($("#dash-error").hidden, false);
  assert.match($("#dash-error-message").textContent, /No se pudo conectar/);
  assert.equal($("#overview").hidden, true, "no se enseña nada a medias");
  assert.equal($("#loading").hidden, true);
  down = false;
  $("#dash-retry").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal($("#dash-error").hidden, true);
  assert.equal($("#overview").hidden, false);
  assert.equal($("#hero-value").textContent, "50 %");
});

test("un informe con otra forma se rechaza con un mensaje claro y no se dibuja", async (t) => {
  const { $ } = await setup(t, {
    fetch: async () => new Response(JSON.stringify({ totals: "no" }), { status: 200, headers: { "Content-Type": "application/json" } }),
  });
  assert.equal($("#dash-error").hidden, false);
  assert.match($("#dash-error-message").textContent, /formato que no se entiende/);
  assert.equal($("#charts").hidden, true);
});

test("si llega una respuesta antigua después de otra más reciente, se ignora", async (t) => {
  let holdFirst = true;
  let releaseFirst = () => {};
  const { $, dom, dash, srv } = await setup(t, {
    wait: false,
    fetch: async (url, init) => {
      if (holdFirst && String(url).endsWith("/stats")) {
        holdFirst = false;
        await new Promise((resolve) => {
          releaseFirst = resolve;
        });
      }
      return fetch(url, init);
    },
  });
  // La primera petición (sin filtros) queda retenida; se pide otra con filtro, que termina antes
  $("#f-priority").value = "low";
  $("#f-priority").dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal($("#kpis [role=listitem] p:nth-child(2)").textContent, "1", "ya se dibujó la respuesta del filtro");
  releaseFirst();
  await dash.ready;
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal($("#kpis [role=listitem] p:nth-child(2)").textContent, "1", "la respuesta retrasada (4 tareas) no pisó a la reciente");
  void srv;
});

test("seguridad: títulos, etiquetas y responsables del informe se muestran como TEXTO, nunca como HTML", async (t) => {
  const payload = "<img src=x onerror=__x=1>";
  const now = Date.now();
  const { $, $$, doc } = await setup(t, {
    tasks: [{ title: payload, priority: "high", status: "done", createdAt: now - 2 * DAY, completedAt: now - DAY, dueDate: isoDay(now + DAY), labels: [payload], assignee: payload }],
  });
  assert.equal(doc.querySelectorAll("img").length, 0);
  assert.equal($("#card-recent tbody td").textContent, payload);
  assert.equal($$("#card-labels li span")[0].textContent, payload);
  assert.equal($$("#card-assignees li span")[0].textContent, payload);
  assert.deepEqual([...$("#f-label").options].map((o) => o.value), ["", payload]);
  assert.equal(doc.defaultView.__x, undefined);
});

test("el tooltip de una barra del panel aparece al enfocarla con el teclado y se oculta al salir", async (t) => {
  const { $, dom } = await setup(t);
  const block = $("#card-status [role=img] > div");
  block.dispatchEvent(new dom.window.FocusEvent("focus"));
  assert.equal($("#viz-tooltip").classList.contains("hidden"), false);
  assert.match($("#viz-tooltip").textContent, /tareas/);
  block.dispatchEvent(new dom.window.FocusEvent("blur"));
  assert.equal($("#viz-tooltip").classList.contains("hidden"), true);
});

test("estructura de la página: un solo título principal, una sola cifra principal, enlace para volver y sin scripts en línea", () => {
  const dom = new JSDOM(HTML);
  const doc = dom.window.document;
  assert.equal(doc.querySelectorAll("h1").length, 1);
  assert.equal(doc.querySelectorAll("#hero-value").length, 1);
  assert.equal(doc.querySelector("a[href='index.html']").textContent.includes("Volver"), true);
  assert.equal(doc.querySelectorAll("script:not([src])").length, 0);
  assert.equal(doc.querySelectorAll("[style]").length, 0, "la CSP no permite estilos en línea");
  assert.equal(doc.querySelectorAll("[onclick],[onchange],[onload]").length, 0);
  assert.equal(doc.documentElement.lang, "es");
});

test("parseReport acepta la forma correcta y rechaza cualquier otra", () => {
  const good = {
    generatedAt: 1,
    totals: { total: 0, todo: 0, inProgress: 0, done: 0, completionRate: null, overdue: 0, dueToday: 0, dueNext7Days: 0, withoutDueDate: 0, recurring: 0 },
    deadlines: { evaluated: 0, onTime: 0, late: 0, onTimeRate: null, averageDaysLate: null, maxDaysLate: null },
    cycleTime: { samples: 0, averageMs: null, medianMs: null, fastestMs: null, slowestMs: null },
    timeTracking: { totalMs: 0, tasksTracked: 0, averagePerTaskMs: null, runningTimers: 0 },
    checklist: { items: 0, done: 0, progressRate: null },
    byPriority: [{ name: "high", total: 1, done: 0, timeMs: 0 }],
    byLabel: [],
    byAssignee: [],
    weekly: [{ weekStart: "2026-11-30", created: 1, completed: 0, timeMs: 0 }],
    recentlyCompleted: [],
    facets: { labels: [], assignees: [] },
  };
  assert.equal(parseReport(good), good);
  const broken = [
    null,
    [],
    "x",
    { ...good, generatedAt: "ayer" },
    { ...good, totals: { ...good.totals, total: "1" } },
    { ...good, deadlines: { ...good.deadlines, onTimeRate: "50" } },
    { ...good, byPriority: [{ name: 1, total: 1, done: 0, timeMs: 0 }] },
    { ...good, weekly: [{ weekStart: 5 }] },
    { ...good, recentlyCompleted: [{ title: 1 }] },
    { ...good, facets: { labels: [1], assignees: [] } },
    { ...good, facets: null },
  ];
  for (const raw of broken) assert.throws(() => parseReport(raw), { name: "ApiError", code: "INVALID_RESPONSE" });
});
