// Exportar e importar tareas (JSON y CSV). Son funciones puras: convierten tareas en texto y texto en tareas VALIDADAS.
//
// Seguridad de la importación (el archivo es una entrada no confiable, como cualquier cuerpo de petición):
//  - Cada campo pasa por la MISMA regla que la API (`FIELD_CHECKS`); lo que no cumple se rechaza con la fila y el campo.
//  - Se ignora el `id` del archivo (el servicio asigna ids nuevos) y se descarta cualquier cronómetro en marcha.
//  - Tope de filas y de tamaño: un archivo enorme no puede agotar la memoria ni la base de datos.
//  - Todo o nada: si hay un solo error no se importa ninguna tarea.
// Seguridad de la exportación a CSV: las celdas que empiezan por = + - @ se prefijan con una comilla (`'`) para que una
// hoja de cálculo no las ejecute como fórmula («CSV injection»); al importar se retira esa comilla.
import { FIELD_CHECKS, isPlainObject } from "../validators/task.validator.js";

export const MAX_IMPORT_TASKS = 500;
export const FORMAT_NAME = "taskflow-tasks";
export const FORMAT_VERSION = 1;
/** Instante máximo aceptado (año 2100): evita fechas absurdas que rompan las estadísticas. */
const MAX_INSTANT = Date.UTC(2100, 0, 1);
const MAX_TIME_SPENT_MS = 1000 * 60 * 60 * 24 * 365; // un año de trabajo en una sola tarea ya es inverosímil

/** @typedef {import("./task.service.js").Task} Task */
/** @typedef {import("./task.service.js").TaskInput} TaskInput */
/** @typedef {import("../validators/task.validator.js").FieldError} FieldError */

/** Datos importados de una tarea: los campos editables más el histórico que se conserva. @typedef {TaskInput & { createdAt?: number, completedAt?: number | null, timeSpentMs?: number }} ImportedTask */

// --------------------------------------------------------------------------------------------------
// Exportar
// --------------------------------------------------------------------------------------------------

/** @param {Task[]} tasks @param {number} now */
export function toJson(tasks, now) {
  return JSON.stringify({ format: FORMAT_NAME, version: FORMAT_VERSION, exportedAt: new Date(now).toISOString(), tasks }, null, 2);
}

export const CSV_COLUMNS = Object.freeze([
  "title",
  "description",
  "status",
  "priority",
  "startDate",
  "dueDate",
  "labels",
  "assignee",
  "recurrence",
  "checklist",
  "createdAt",
  "completedAt",
  "timeSpentMs",
]);

/** @param {string} value */
const neutralizeFormula = (value) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);

/** @param {string} value */
const quote = (value) => (/[",\n\r;]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

/** @param {number | null} ms */
const isoInstant = (ms) => (ms === null ? "" : new Date(ms).toISOString());

/** @param {Task["checklist"]} items */
const checklistToText = (items) => items.map((item) => `[${item.done ? "x" : " "}] ${item.text.replace(/\|/g, "/")}`).join(" | ");

/** @param {Task[]} tasks @returns {string} CSV con BOM (para que Excel respete las tildes) y saltos de línea CRLF. */
export function toCsv(tasks) {
  const rows = tasks.map((task) =>
    [
      task.title,
      task.description,
      task.status,
      task.priority,
      task.startDate ?? "",
      task.dueDate ?? "",
      task.labels.map((label) => label.replace(/;/g, ",")).join(";"),
      task.assignee ?? "",
      task.recurrence ?? "",
      checklistToText(task.checklist),
      isoInstant(task.createdAt),
      isoInstant(task.completedAt),
      String(task.timeSpentMs),
    ]
      .map((cell) => quote(neutralizeFormula(cell)))
      .join(","),
  );
  return `\uFEFF${[CSV_COLUMNS.join(","), ...rows].join("\r\n")}\r\n`;
}

// --------------------------------------------------------------------------------------------------
// Importar
// --------------------------------------------------------------------------------------------------

/**
 * Analiza CSV (RFC 4180): campos entre comillas con comas y saltos de línea dentro, comillas dobles escapadas.
 * @param {string} text @param {string} delimiter @returns {string[][]}
 */
export function parseCsvRows(text, delimiter) {
  /** @type {string[][]} */
  const rows = [];
  let row = /** @type {string[]} */ ([]);
  let cell = "";
  let inQuotes = false;
  const endCell = () => {
    row.push(cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    if (row.some((value) => value !== "")) rows.push(row); // las líneas totalmente vacías se ignoran
    row = [];
  };
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') inQuotes = false;
      else cell += char;
    } else if (char === '"') inQuotes = true;
    else if (char === delimiter) endCell();
    else if (char === "\n") endRow();
    else if (char === "\r") {
      if (text[i + 1] === "\n") i += 1;
      endRow();
    } else cell += char;
  }
  if (inQuotes) throw new Error("unterminated-quote");
  if (cell !== "" || row.length > 0) endRow();
  return rows;
}

/** @param {string} value */
const restoreFormula = (value) => (/^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value);

/** @param {string} text @returns {Array<{ id?: string, text: string, done: boolean }>} */
function checklistFromText(text) {
  if (text.trim() === "") return [];
  return text.split("|").map((part) => {
    const match = /^\s*\[([xX ])\]\s*(.*)$/s.exec(part);
    return match ? { text: match[2], done: match[1].toLowerCase() === "x" } : { text: part, done: false };
  });
}

/** @param {string} text @returns {unknown} */
function instantFromText(text) {
  if (text.trim() === "") return null;
  const ms = Date.parse(text);
  return Number.isNaN(ms) ? text : ms; // un texto no válido se devuelve tal cual para que lo rechace la validación
}

/**
 * Convierte el CSV en objetos «crudos» (todavía sin validar), uno por fila. Ignora el orden de las columnas.
 * @param {string} text
 * @returns {{ ok: true, items: Array<Record<string, unknown>> } | { ok: false, errors: FieldError[] }}
 */
function csvToRaw(text) {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0];
  const delimiter = firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";
  /** @type {string[][]} */
  let rows;
  try {
    rows = parseCsvRows(clean, delimiter);
  } catch {
    return { ok: false, errors: [{ field: "data", message: "El CSV tiene unas comillas sin cerrar." }] };
  }
  if (rows.length === 0) return { ok: false, errors: [{ field: "data", message: "El CSV está vacío." }] };
  const header = rows[0].map((name) => name.trim());
  if (!header.includes("title")) return { ok: false, errors: [{ field: "data", message: "La primera fila del CSV debe incluir la columna «title»." }] };
  const unknown = header.filter((name) => !CSV_COLUMNS.includes(name));
  if (unknown.length > 0) return { ok: false, errors: unknown.map((name) => ({ field: name, message: "Columna no reconocida." })) };

  const items = rows.slice(1).map((cells) => {
    /** @type {Record<string, unknown>} */
    const item = {};
    header.forEach((name, index) => {
      const raw = restoreFormula(cells[index] ?? "");
      if (name === "title" || name === "description") item[name] = raw;
      else if (raw === "") return; // celda vacía = campo no informado (toma su valor por defecto)
      else if (name === "labels") item.labels = raw.split(";").map((label) => label.trim()).filter((label) => label !== "");
      else if (name === "checklist") item.checklist = checklistFromText(raw);
      else if (name === "createdAt" || name === "completedAt") item[name] = instantFromText(raw);
      else if (name === "timeSpentMs") item.timeSpentMs = /^\d+$/.test(raw) ? Number(raw) : raw;
      else item[name] = raw;
    });
    return item;
  });
  return { ok: true, items };
}

/** @param {unknown} value @param {number} min */
const isInstant = (value, min) => typeof value === "number" && Number.isInteger(value) && value >= min && value <= MAX_INSTANT;

const HISTORY_FIELDS = ["createdAt", "completedAt", "timeSpentMs"];
/** Campos que un archivo puede traer y se ignoran en silencio (los asigna el sistema). */
const IGNORED_FIELDS = ["id", "completed", "timerStartedAt"];

/**
 * @param {unknown} raw @param {string} where Prefijo para los errores (p. ej. «tasks[3]»).
 * @returns {{ value: ImportedTask, errors: FieldError[] }}
 */
function validateImported(raw, where) {
  /** @type {FieldError[]} */
  const errors = [];
  if (!isPlainObject(raw)) return { value: {}, errors: [{ field: where, message: "Cada tarea debe ser un objeto." }] };
  /** @type {Record<string, any>} */
  const value = {};
  for (const [name, content] of Object.entries(raw)) {
    const field = `${where}.${name}`;
    if (IGNORED_FIELDS.includes(name)) continue;
    if (HISTORY_FIELDS.includes(name)) {
      if (name === "timeSpentMs" ? isInstant(content, 0) && /** @type {number} */ (content) <= MAX_TIME_SPENT_MS : name === "completedAt" ? content === null || isInstant(content, 0) : isInstant(content, 0)) value[name] = content;
      else errors.push({ field, message: name === "timeSpentMs" ? "Debe ser un número entero de milisegundos, no negativo y razonable." : "Debe ser un instante válido." });
      continue;
    }
    const check = FIELD_CHECKS[name];
    if (!check || name === "completed") {
      errors.push({ field, message: "Campo no permitido." });
      continue;
    }
    const result = check(content);
    if ("error" in result) errors.push({ field, message: result.error });
    else value[name] = result.value;
  }
  if (!("title" in raw)) errors.push({ field: `${where}.title`, message: "El título es obligatorio." });
  if (typeof value.startDate === "string" && typeof value.dueDate === "string" && value.dueDate < value.startDate) {
    errors.push({ field: `${where}.dueDate`, message: "La fecha límite no puede ser anterior a la fecha de inicio." });
  }
  if (typeof value.createdAt === "number" && typeof value.completedAt === "number" && value.completedAt < value.createdAt) {
    errors.push({ field: `${where}.completedAt`, message: "La fecha de finalización no puede ser anterior a la de creación." });
  }
  value.priority ??= "medium";
  return { value, errors };
}

/**
 * Valida el contenido de una importación. Acepta el formato propio (`{ format, version, tasks }`), una lista de tareas
 * suelta, o CSV (`format: "csv"` y el texto en `data`).
 * @param {unknown} body
 * @returns {{ ok: true, tasks: ImportedTask[] } | { ok: false, errors: FieldError[] }}
 */
export function parseImport(body) {
  if (!isPlainObject(body)) return { ok: false, errors: [{ field: "body", message: "El cuerpo debe ser un objeto JSON." }] };
  const allowed = ["mode", "format", "data", "tasks"];
  const extra = Object.keys(body).filter((key) => !allowed.includes(key));
  if (extra.length > 0) return { ok: false, errors: extra.map((field) => ({ field, message: "Campo no permitido." })) };

  /** @type {unknown[]} */
  let rawTasks;
  if (body.format === "csv") {
    if (typeof body.data !== "string") return { ok: false, errors: [{ field: "data", message: "Para importar CSV envía el texto en «data»." }] };
    const parsed = csvToRaw(body.data);
    if (!parsed.ok) return parsed;
    rawTasks = parsed.items;
  } else if (body.format === undefined || body.format === "json") {
    const source = "data" in body ? body.data : body.tasks;
    if (Array.isArray(source)) rawTasks = source;
    else if (isPlainObject(source) && source.format === FORMAT_NAME && Array.isArray(source.tasks)) {
      if (source.version !== FORMAT_VERSION) return { ok: false, errors: [{ field: "data.version", message: `Versión de archivo no admitida (se espera ${FORMAT_VERSION}).` }] };
      rawTasks = source.tasks;
    } else return { ok: false, errors: [{ field: "tasks", message: "Envía la lista de tareas en «tasks» o un archivo de TaskFlow en «data»." }] };
  } else return { ok: false, errors: [{ field: "format", message: "El formato debe ser json o csv." }] };

  if (rawTasks.length === 0) return { ok: false, errors: [{ field: "tasks", message: "No hay ninguna tarea que importar." }] };
  if (rawTasks.length > MAX_IMPORT_TASKS) return { ok: false, errors: [{ field: "tasks", message: `No se pueden importar más de ${MAX_IMPORT_TASKS} tareas de una vez.` }] };

  /** @type {FieldError[]} */
  const errors = [];
  const tasks = rawTasks.map((raw, index) => {
    const result = validateImported(raw, `tasks[${index}]`);
    errors.push(...result.errors);
    return result.value;
  });
  // Se limita el volumen de errores devueltos para no responder con un cuerpo gigante.
  return errors.length > 0 ? { ok: false, errors: errors.slice(0, 50) } : { ok: true, tasks };
}
