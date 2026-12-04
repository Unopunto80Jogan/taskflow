// Gráficos del panel de estadísticas, construidos con el DOM (HTML y SVG) y sin librerías: la CSP del proyecto solo
// permite scripts propios. Reglas de la guía de visualización que se aplican aquí:
//  - marcas finas (barras ≤ 24 px con el extremo redondeado, líneas de 2 px), cuadrícula recesiva de 1 px continua,
//  - un solo eje (nunca doble eje), color por ENTIDAD (el mismo estado, siempre el mismo color),
//  - leyenda siempre que hay 2 o más series, etiquetas directas solo cuando caben, vista de tabla de cada gráfico,
//  - tooltip en cada marca (ratón y teclado), cuyo contenido SIEMPRE está también en la vista de tabla,
//  - todo texto de los datos entra con `textContent` (nunca como HTML).
// Las clases de Tailwind se escriben COMPLETAS (el compilador solo detecta nombres enteros).

const SVG_NS = "http://www.w3.org/2000/svg";

/** Clases por entidad. Una tabla única evita que el mismo estado tenga dos colores en dos gráficos. */
export const COLORS = Object.freeze({
  todo: { bg: "bg-viz-todo", fill: "fill-viz-todo", stroke: "stroke-viz-todo", ink: "text-viz-ink" },
  progress: { bg: "bg-viz-progress", fill: "fill-viz-progress", stroke: "stroke-viz-progress", ink: "text-white" },
  done: { bg: "bg-viz-done", fill: "fill-viz-done", stroke: "stroke-viz-done", ink: "text-white" },
  late: { bg: "bg-viz-late", fill: "fill-viz-late", stroke: "stroke-viz-late", ink: "text-white" },
  created: { bg: "bg-viz-todo", fill: "fill-viz-todo", stroke: "stroke-viz-todo", ink: "text-viz-ink" },
  high: { bg: "bg-viz-high", fill: "fill-viz-high", stroke: "stroke-viz-high", ink: "text-white" },
  medium: { bg: "bg-viz-medium", fill: "fill-viz-medium", stroke: "stroke-viz-medium", ink: "text-white" },
  low: { bg: "bg-viz-low", fill: "fill-viz-low", stroke: "stroke-viz-low", ink: "text-viz-ink" },
  accent: { bg: "bg-viz-progress", fill: "fill-viz-progress", stroke: "stroke-viz-progress", ink: "text-white" },
});

/** @typedef {keyof typeof COLORS} ColorKey */
/** @typedef {{ color: ColorKey, name: string, value: string }} TipRow */

/**
 * @param {Document} doc @param {string} tag @param {string} [className] @param {string} [text]
 * @returns {HTMLElement}
 */
export function el(doc, tag, className = "", text) {
  const element = doc.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/**
 * @param {Document} doc @param {string} name @param {Record<string, string | number>} [attrs] @param {Element[]} [children]
 * @returns {SVGElement}
 */
function svg(doc, name, attrs = {}, children = []) {
  const element = doc.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value));
  element.append(...children);
  return /** @type {SVGElement} */ (element);
}

/**
 * Una cifra redonda ≥ `value` con una cuadrícula legible (1, 2, 5, 10, 20…).
 * @param {number} value @param {number} [target] Nº aproximado de divisiones.
 * @param {boolean} [integer] Solo pasos enteros (para contar tareas: nunca «2,5 tareas»).
 */
export function niceScale(value, target = 4, integer = false) {
  const raw = Math.max(value, Number.EPSILON) / target;
  const power = 10 ** Math.floor(Math.log10(raw));
  const multipliers = integer ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  const found = multipliers.map((m) => m * power).find((candidate) => candidate >= raw) ?? 10 * power;
  const step = integer ? Math.max(1, found) : found;
  return { step, max: Math.max(step, Math.ceil(value / step - 1e-9) * step) };
}

const trim = (/** @type {number} */ n) => String(Number(n.toFixed(2)));

// ---------------------------------------------------------------------------------------------------- tooltip

/**
 * Un único tooltip para todo el panel. Su contenido es secundario: lo que muestra también está en la vista de tabla.
 * @param {Document} doc
 */
export function createTooltip(doc) {
  const box = el(doc, "div", "pointer-events-none fixed left-0 top-0 z-50 hidden max-w-xs rounded-lg border border-slate-200 bg-white p-2 text-xs shadow-lg");
  box.setAttribute("role", "tooltip");
  box.id = "viz-tooltip";
  doc.body.append(box);

  /** @param {number} x @param {number} y @param {string} title @param {TipRow[]} rows */
  function show(x, y, title, rows) {
    box.replaceChildren(
      el(doc, "p", "mb-1 text-viz-muted", title),
      ...rows.map((row) => {
        const line = el(doc, "p", "flex items-center gap-2");
        const key = el(doc, "span", `inline-block h-0.5 w-3 shrink-0 ${COLORS[row.color].bg}`);
        line.append(key, el(doc, "strong", "font-semibold text-viz-ink", row.value), el(doc, "span", "text-viz-muted", row.name));
        return line;
      }),
    );
    box.classList.remove("hidden");
    const width = box.offsetWidth || 160;
    const viewport = doc.defaultView?.innerWidth || 1024;
    box.style.left = `${Math.max(4, Math.min(x + 12, viewport - width - 8))}px`;
    box.style.top = `${y + 14}px`;
  }

  function hide() {
    box.classList.add("hidden");
  }

  /**
   * Muestra el tooltip al pasar el ratón o al enfocar con el teclado.
   * @param {Element} target @param {string} title @param {TipRow[]} rows
   */
  function bind(target, title, rows) {
    target.addEventListener("pointermove", (event) => show(/** @type {PointerEvent} */ (event).clientX, /** @type {PointerEvent} */ (event).clientY, title, rows));
    target.addEventListener("pointerleave", hide);
    target.addEventListener("focus", () => {
      const rect = target.getBoundingClientRect();
      show(rect.left + rect.width / 2, rect.bottom, title, rows);
    });
    target.addEventListener("blur", hide);
  }

  return { show, hide, bind, element: box };
}

/** @typedef {ReturnType<typeof createTooltip>} Tooltip */

// ---------------------------------------------------------------------------------------------------- leyenda y tabla

/**
 * @param {Document} doc
 * @param {Array<{ name: string, value?: string, color: ColorKey, line?: boolean }>} items
 */
export function legend(doc, items) {
  const list = el(doc, "ul", "mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-viz-muted");
  for (const item of items) {
    const entry = el(doc, "li", "flex items-center gap-1.5");
    const key = el(doc, "span", `inline-block shrink-0 ${item.line ? "h-0.5 w-4" : "h-2.5 w-2.5 rounded-sm"} ${COLORS[item.color].bg}`);
    entry.append(key, el(doc, "span", "", item.name));
    if (item.value !== undefined) entry.append(el(doc, "strong", "font-semibold text-viz-ink", item.value));
    list.append(entry);
  }
  return list;
}

/**
 * Vista de tabla de un gráfico: todo lo que el tooltip enseña, sin necesidad de ratón.
 * @param {Document} doc @param {string[]} headers @param {string[][]} rows
 */
export function tableView(doc, headers, rows) {
  const details = el(doc, "details", "mt-2 text-xs");
  details.append(el(doc, "summary", "cursor-pointer text-viz-muted", "Ver como tabla"));
  const table = el(doc, "table", "mt-2 w-full text-left");
  const head = el(doc, "tr");
  for (const header of headers) head.append(el(doc, "th", "border-b border-viz-grid py-1 pr-3 font-semibold text-viz-muted", header));
  const thead = el(doc, "thead");
  thead.append(head);
  table.append(thead);
  const body = el(doc, "tbody");
  for (const row of rows) {
    const tr = el(doc, "tr");
    row.forEach((cell, index) => tr.append(el(doc, index === 0 ? "th" : "td", `border-b border-viz-grid py-1 pr-3 tabular-nums ${index === 0 ? "font-normal text-viz-ink" : "text-viz-ink"}`, cell)));
    body.append(tr);
  }
  table.append(body);
  details.append(table);
  return details;
}

/** Mensaje cuando no hay datos que dibujar. @param {Document} doc @param {string} text */
export function emptyNote(doc, text) {
  return el(doc, "p", "rounded-lg bg-slate-50 p-4 text-center text-sm text-viz-muted", text);
}

// ---------------------------------------------------------------------------------------------------- barra segmentada

/**
 * Un todo repartido en partes (≤ 6): cada parte es un bloque con su porcentaje dentro si cabe. Los bloques se separan con
 * un hueco de 2 px y el nombre, el valor y el icono van en el tooltip y en la leyenda (el color nunca va solo).
 * @param {Document} doc @param {Tooltip} tip
 * @param {Array<{ name: string, value: number, color: ColorKey, icon?: string }>} parts
 * @param {{ ariaLabel: string, unit?: string }} options
 */
export function segmentedBar(doc, tip, parts, { ariaLabel, unit = "tareas" }) {
  const visible = parts.filter((part) => part.value > 0);
  const total = visible.reduce((sum, part) => sum + part.value, 0);
  const bar = el(doc, "div", "flex h-7 w-full gap-0.5 overflow-hidden rounded-md");
  bar.setAttribute("role", "img");
  bar.setAttribute("aria-label", ariaLabel);
  for (const part of visible) {
    const share = (part.value / total) * 100;
    const block = el(doc, "div", `flex min-w-0 items-center justify-center truncate px-1 text-xs font-semibold ${COLORS[part.color].bg} ${COLORS[part.color].ink} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-viz-ink`);
    block.style.flexGrow = String(part.value);
    block.style.flexBasis = "0px";
    block.tabIndex = 0;
    block.setAttribute("aria-label", `${part.name}: ${part.value} ${unit} (${Math.round(share)} %)`);
    // Solo se escribe dentro del bloque si hay sitio de sobra; si no, el valor vive en el tooltip y en la leyenda
    if (share >= 14) block.textContent = `${part.icon ? `${part.icon} ` : ""}${Math.round(share)} %`;
    tip.bind(block, part.name, [{ color: part.color, name: unit, value: `${part.value} · ${Math.round(share)} %` }]);
    bar.append(block);
  }
  return bar;
}

// ---------------------------------------------------------------------------------------------------- barras horizontales

/**
 * Barras ordenadas de mayor a menor, alineadas en una misma línea base, con el valor en la punta.
 * @param {Document} doc @param {Tooltip} tip
 * @param {Array<{ name: string, value: number, color: ColorKey, text: string, rows: TipRow[] }>} rows
 */
export function hBars(doc, tip, rows) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  const list = el(doc, "ul", "flex flex-col gap-2");
  for (const row of rows) {
    const item = el(doc, "li", "grid grid-cols-[minmax(0,7rem)_1fr_7.5rem] items-center gap-3 rounded text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-viz-ink");
    item.tabIndex = 0;
    const name = el(doc, "span", "truncate text-viz-ink", row.name);
    name.title = row.name;
    const track = el(doc, "div", "h-2 rounded-full bg-slate-100");
    const fill = el(doc, "div", `h-2 rounded-full ${COLORS[row.color].bg}`);
    fill.style.width = `${Math.max(2, (row.value / max) * 100)}%`;
    track.append(fill);
    item.append(name, track, el(doc, "span", "text-right text-xs tabular-nums text-viz-muted", row.text));
    item.setAttribute("aria-label", `${row.name}: ${row.text}`);
    tip.bind(item, row.name, row.rows);
    list.append(item);
  }
  return list;
}

// ---------------------------------------------------------------------------------------------------- línea (tendencia)

/**
 * Líneas de 2 px con un solo eje y rejilla de 1 px. Un cursor vertical sigue al ratón (o a las flechas del teclado) y el
 * tooltip lista TODAS las series de esa posición. Con ≥ 2 series hay leyenda y, si no se pisan, etiquetas directas al final.
 * @param {Document} doc @param {Tooltip} tip
 * @param {{ labels: string[], titles: string[], series: Array<{ name: string, values: number[], color: ColorKey }>, ariaLabel: string, format?: (n: number) => string, width?: number }} data
 */
export function lineChart(doc, tip, { labels, titles, series, ariaLabel, format = String, width = 640 }) {
  const W = width; // se ajusta al ancho real de la tarjeta para que el texto no se estire
  const H = 240;
  const n = labels.length;
  const { max, step } = niceScale(Math.max(1, ...series.flatMap((s) => s.values)), 4, true);
  const top = 14;
  const bottom = 30;
  // Las etiquetas directas van a la derecha del último punto; si dos series acaban juntas se renuncia a ellas (leyenda + tooltip)
  const endY = series.map((s) => top + (H - top - bottom) * (1 - (s.values[n - 1] ?? 0) / max));
  const collide = endY.some((a, i) => endY.some((b, j) => i < j && Math.abs(a - b) < 16));
  const m = { l: 40, r: collide ? 20 : 104, t: top, b: bottom };
  const x = (/** @type {number} */ i) => m.l + (n === 1 ? (W - m.l - m.r) / 2 : (i * (W - m.l - m.r)) / (n - 1));
  const y = (/** @type {number} */ v) => m.t + (H - m.t - m.b) * (1 - v / max);

  const root = svg(doc, "svg", { viewBox: `0 0 ${W} ${H}`, class: "h-auto w-full", role: "img", "aria-label": ariaLabel });
  for (let v = 0; v <= max + 1e-9; v += step) {
    root.append(svg(doc, "line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), "stroke-width": 1, class: v === 0 ? "stroke-viz-axis" : "stroke-viz-grid" }));
    const tick = svg(doc, "text", { x: m.l - 8, y: y(v) + 4, "text-anchor": "end", "font-size": 12, class: "fill-viz-muted" });
    tick.textContent = trim(v);
    root.append(tick);
  }
  labels.forEach((label, i) => {
    const text = svg(doc, "text", { x: x(i), y: H - 9, "text-anchor": "middle", "font-size": 12, class: "fill-viz-muted" });
    text.textContent = label;
    root.append(text);
  });
  for (const s of series) {
    const d = s.values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
    root.append(svg(doc, "path", { d, fill: "none", "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round", class: COLORS[s.color].stroke }));
  }

  series.forEach((s, i) => {
    root.append(svg(doc, "circle", { cx: x(n - 1), cy: endY[i], r: 4, "stroke-width": 2, stroke: "#ffffff", class: COLORS[s.color].fill }));
    if (!collide) {
      const text = svg(doc, "text", { x: x(n - 1) + 10, y: endY[i] + 4, "text-anchor": "start", "font-size": 12, "font-weight": 600, class: "fill-viz-ink" });
      text.textContent = s.name;
      root.append(text);
    }
  });

  // Capa interactiva: cursor + puntos resaltados + tooltip
  const cursor = svg(doc, "line", { y1: m.t, y2: H - m.b, "stroke-width": 1, class: "stroke-viz-axis", visibility: "hidden" });
  const dots = series.map((s) => svg(doc, "circle", { r: 5, "stroke-width": 2, stroke: "#ffffff", class: COLORS[s.color].fill, visibility: "hidden" }));
  const hit = svg(doc, "rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: "transparent", tabindex: 0, "aria-label": `${ariaLabel}. Usa las flechas para recorrer las semanas.` });
  root.append(cursor, ...dots, hit);

  let current = -1;
  /** @param {number} index @param {number} clientX @param {number} clientY */
  function showAt(index, clientX, clientY) {
    current = Math.max(0, Math.min(n - 1, index));
    cursor.setAttribute("x1", String(x(current)));
    cursor.setAttribute("x2", String(x(current)));
    cursor.setAttribute("visibility", "visible");
    dots.forEach((dot, i) => {
      dot.setAttribute("cx", String(x(current)));
      dot.setAttribute("cy", String(y(series[i].values[current] ?? 0)));
      dot.setAttribute("visibility", "visible");
    });
    tip.show(clientX, clientY, titles[current], series.map((s) => ({ color: s.color, name: s.name, value: format(s.values[current] ?? 0) })));
  }
  function clear() {
    current = -1;
    cursor.setAttribute("visibility", "hidden");
    for (const dot of dots) dot.setAttribute("visibility", "hidden");
    tip.hide();
  }
  hit.addEventListener("pointermove", (event) => {
    const rect = root.getBoundingClientRect();
    const scale = rect.width > 0 ? W / rect.width : 1;
    const px = (/** @type {PointerEvent} */ (event).clientX - rect.left) * scale;
    const index = n === 1 ? 0 : Math.round(((px - m.l) / (W - m.l - m.r)) * (n - 1)); // la semana MÁS CERCANA al ratón
    showAt(index, /** @type {PointerEvent} */ (event).clientX, /** @type {PointerEvent} */ (event).clientY);
  });
  hit.addEventListener("pointerleave", clear);
  hit.addEventListener("blur", clear);
  hit.addEventListener("focus", () => {
    const rect = hit.getBoundingClientRect();
    showAt(n - 1, rect.right, rect.bottom);
  });
  hit.addEventListener("keydown", (event) => {
    const key = /** @type {KeyboardEvent} */ (event).key;
    if (key !== "ArrowLeft" && key !== "ArrowRight") return;
    event.preventDefault();
    const rect = hit.getBoundingClientRect();
    showAt(current + (key === "ArrowRight" ? 1 : -1), rect.left + (rect.width * (x(Math.max(0, current)) - m.l)) / (W - m.l - m.r), rect.bottom);
  });

  const wrapper = el(doc, "div");
  wrapper.append(root);
  return wrapper;
}

// ---------------------------------------------------------------------------------------------------- columnas

/**
 * Columnas de una sola serie (≤ 24 px, extremo superior redondeado, base recta) con una barra transparente más ancha
 * como zona de contacto. Los valores llegan ya en la unidad del eje (minutos, horas…).
 * @param {Document} doc @param {Tooltip} tip
 * @param {{ labels: string[], titles: string[], values: number[], color: ColorKey, seriesName: string, ariaLabel: string, tick: (n: number) => string, format: (n: number) => string }} data
 */
export function columnChart(doc, tip, { labels, titles, values, color, seriesName, ariaLabel, tick, format }) {
  const W = 640;
  const H = 220;
  const m = { l: 52, r: 12, t: 12, b: 30 };
  const n = values.length;
  const { max, step } = niceScale(Math.max(...values, Number.EPSILON));
  const band = (W - m.l - m.r) / n;
  const barWidth = Math.min(24, band * 0.5);
  const base = H - m.b;
  const y = (/** @type {number} */ v) => m.t + (base - m.t) * (1 - v / max);

  const root = svg(doc, "svg", { viewBox: `0 0 ${W} ${H}`, class: "h-auto w-full", role: "img", "aria-label": ariaLabel });
  for (let v = 0; v <= max + 1e-9; v += step) {
    root.append(svg(doc, "line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), "stroke-width": 1, class: v === 0 ? "stroke-viz-axis" : "stroke-viz-grid" }));
    const text = svg(doc, "text", { x: m.l - 8, y: y(v) + 4, "text-anchor": "end", "font-size": 14, class: "fill-viz-muted" });
    text.textContent = tick(v);
    root.append(text);
  }
  values.forEach((value, i) => {
    const cx = m.l + band * i + band / 2;
    const top = y(value);
    const height = base - top;
    if (height > 0.5) {
      const r = Math.min(4, height / 2, barWidth / 2);
      const left = cx - barWidth / 2;
      // Extremo superior redondeado y base recta, anclada a la línea de base
      const d = `M${left} ${base} V${top + r} Q${left} ${top} ${left + r} ${top} H${left + barWidth - r} Q${left + barWidth} ${top} ${left + barWidth} ${top + r} V${base} Z`;
      root.append(svg(doc, "path", { d, class: COLORS[color].fill }));
    }
    const label = svg(doc, "text", { x: cx, y: H - 9, "text-anchor": "middle", "font-size": 14, class: "fill-viz-muted" });
    label.textContent = labels[i];
    root.append(label);
    // Zona de contacto: toda la franja de la semana, mucho mayor que la columna
    const hit = svg(doc, "rect", { x: cx - band / 2, y: m.t, width: band, height: base - m.t, fill: "transparent", tabindex: 0, "aria-label": `${titles[i]}: ${format(value)}` });
    tip.bind(hit, titles[i], [{ color, name: seriesName, value: format(value) }]);
    root.append(hit);
  });
  const wrapper = el(doc, "div");
  wrapper.append(root);
  return wrapper;
}
