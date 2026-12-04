// Validación en la frontera de red. Regla de oro del backend: NUNCA se confía en lo que envía el cliente.
// Son funciones puras: reciben el cuerpo de la petición y devuelven un resultado, sin tocar Express.
//
// Cada campo tiene UNA regla (la tabla FIELD_CHECKS) que se reutiliza en POST, PUT, PATCH y en la importación.
// Cualquier campo que no esté en la tabla se rechaza (evita la asignación masiva: que un cliente intente fijar `id`,
// `createdAt`, el tiempo registrado u otros campos internos).
import { isIsoDate } from "../domain/dates.js";

export const PRIORITIES = Object.freeze(["low", "medium", "high"]);
export const STATUSES = Object.freeze(["todo", "in_progress", "done"]);
export const RECURRENCES = Object.freeze(["daily", "weekly", "monthly"]);
export const DEFAULT_PRIORITY = "medium";
export const MAX_TITLE_LENGTH = 120;
export const MAX_DESCRIPTION_LENGTH = 2000;
export const MAX_LABELS = 10;
export const MAX_LABEL_LENGTH = 30;
export const MAX_CHECKLIST_ITEMS = 30;
export const MAX_ASSIGNEE_LENGTH = 60;

/** @typedef {{ field: string, message: string }} FieldError */

/**
 * @template T
 * @typedef {{ ok: true, value: T } | { ok: false, errors: FieldError[] }} Result
 */

/** @typedef {{ value: unknown } | { error: string }} Check */

/** @param {unknown} value @returns {value is Record<string, unknown>} */
export const isPlainObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/** Colapsa cualquier secuencia de espacios (también tabuladores y saltos de línea) y recorta los extremos. @param {string} text */
const normalize = (text) => text.replace(/\s+/g, " ").trim();

/**
 * @param {Record<string, unknown>} body
 * @param {readonly string[]} allowed
 * @returns {FieldError[]}
 */
function unknownFields(body, allowed) {
  return Object.keys(body)
    .filter((key) => !allowed.includes(key))
    .map((key) => ({ field: key, message: "Campo no permitido." }));
}

/** @param {unknown} value @returns {Check} */
function checkTitle(value) {
  if (typeof value !== "string") return { error: "El título es obligatorio y debe ser un texto." };
  const title = normalize(value);
  if (title.length === 0) return { error: "El título no puede estar vacío." };
  if (title.length > MAX_TITLE_LENGTH) return { error: `El título no puede superar ${MAX_TITLE_LENGTH} caracteres.` };
  return { value: title };
}

/** @param {unknown} value @returns {Check} */
function checkDescription(value) {
  if (typeof value !== "string") return { error: "La descripción debe ser un texto." };
  const description = value.replace(/\r\n/g, "\n").trim();
  if (description.length > MAX_DESCRIPTION_LENGTH) return { error: `La descripción no puede superar ${MAX_DESCRIPTION_LENGTH} caracteres.` };
  return { value: description };
}

/** @param {unknown} value @returns {Check} */
function checkPriority(value) {
  if (typeof value !== "string" || !PRIORITIES.includes(value)) return { error: `La prioridad debe ser una de: ${PRIORITIES.join(", ")}.` };
  return { value };
}

/** @param {unknown} value @returns {Check} */
function checkStatus(value) {
  if (typeof value !== "string" || !STATUSES.includes(value)) return { error: `El estado debe ser uno de: ${STATUSES.join(", ")}.` };
  return { value };
}

/** @param {unknown} value @returns {Check} */
function checkCompleted(value) {
  if (typeof value !== "boolean") return { error: "completed debe ser true o false." };
  return { value };
}

/** Fecha `AAAA-MM-DD` real, o null para quitarla. @param {unknown} value @returns {Check} */
function checkDate(value) {
  if (value === null) return { value: null };
  if (!isIsoDate(value)) return { error: "La fecha debe tener el formato AAAA-MM-DD y existir en el calendario, o ser null." };
  return { value };
}

/** @param {unknown} value @returns {Check} */
function checkLabels(value) {
  if (!Array.isArray(value)) return { error: "labels debe ser una lista de textos." };
  if (value.length > MAX_LABELS) return { error: `No puede haber más de ${MAX_LABELS} etiquetas.` };
  /** @type {string[]} */
  const labels = [];
  for (const raw of value) {
    if (typeof raw !== "string") return { error: "Cada etiqueta debe ser un texto." };
    const label = normalize(raw);
    if (label.length === 0 || label.length > MAX_LABEL_LENGTH) return { error: `Cada etiqueta debe tener entre 1 y ${MAX_LABEL_LENGTH} caracteres.` };
    if (!labels.some((existing) => existing.toLowerCase() === label.toLowerCase())) labels.push(label);
  }
  return { value: labels };
}

/** @param {unknown} value @returns {Check} */
function checkChecklist(value) {
  if (!Array.isArray(value)) return { error: "checklist debe ser una lista de subtareas." };
  if (value.length > MAX_CHECKLIST_ITEMS) return { error: `No puede haber más de ${MAX_CHECKLIST_ITEMS} subtareas.` };
  const items = [];
  for (const raw of value) {
    if (!isPlainObject(raw)) return { error: "Cada subtarea debe ser un objeto { text, done }." };
    if (Object.keys(raw).some((key) => !["id", "text", "done"].includes(key))) return { error: "Una subtarea solo puede tener id, text y done." };
    if (typeof raw.text !== "string") return { error: "El texto de la subtarea es obligatorio." };
    const text = normalize(raw.text);
    if (text.length === 0 || text.length > MAX_TITLE_LENGTH) return { error: `El texto de una subtarea debe tener entre 1 y ${MAX_TITLE_LENGTH} caracteres.` };
    if (typeof raw.done !== "boolean") return { error: "done de una subtarea debe ser true o false." };
    if ("id" in raw && (typeof raw.id !== "string" || raw.id.length === 0 || raw.id.length > 64)) return { error: "El id de una subtarea debe ser un texto de 1 a 64 caracteres." };
    items.push("id" in raw ? { id: raw.id, text, done: raw.done } : { text, done: raw.done });
  }
  return { value: items };
}

/** @param {unknown} value @returns {Check} */
function checkAssignee(value) {
  if (value === null) return { value: null };
  if (typeof value !== "string") return { error: "assignee debe ser un texto o null." };
  const assignee = normalize(value);
  if (assignee.length === 0 || assignee.length > MAX_ASSIGNEE_LENGTH) return { error: `El responsable debe tener entre 1 y ${MAX_ASSIGNEE_LENGTH} caracteres.` };
  return { value: assignee };
}

/** @param {unknown} value @returns {Check} */
function checkRecurrence(value) {
  if (value === null) return { value: null };
  if (typeof value !== "string" || !RECURRENCES.includes(value)) return { error: `La repetición debe ser null o una de: ${RECURRENCES.join(", ")}.` };
  return { value };
}

/** Regla de cada campo editable. @type {Record<string, (value: unknown) => Check>} */
export const FIELD_CHECKS = {
  title: checkTitle,
  description: checkDescription,
  priority: checkPriority,
  status: checkStatus,
  completed: checkCompleted,
  startDate: checkDate,
  dueDate: checkDate,
  labels: checkLabels,
  checklist: checkChecklist,
  assignee: checkAssignee,
  recurrence: checkRecurrence,
};

const BODY_ERROR = [{ field: "body", message: "El cuerpo debe ser un objeto JSON." }];

/**
 * Valida los campos presentes (y los obligatorios) de un cuerpo, y la coherencia entre fechas y entre estado y
 * `completed`.
 * @param {Record<string, unknown>} body
 * @param {{ required: readonly string[], allowed: readonly string[] }} rules
 * @returns {{ value: Record<string, any>, errors: FieldError[] }}
 */
function collect(body, { required, allowed }) {
  const errors = unknownFields(body, allowed);
  /** @type {Record<string, any>} */
  const value = {};
  for (const name of allowed) {
    if (!(name in body) && !required.includes(name)) continue;
    const check = FIELD_CHECKS[name](body[name]);
    if ("error" in check) errors.push({ field: name, message: check.error });
    else value[name] = check.value;
  }
  if (typeof value.startDate === "string" && typeof value.dueDate === "string" && value.dueDate < value.startDate) {
    errors.push({ field: "dueDate", message: "La fecha límite no puede ser anterior a la fecha de inicio." });
  }
  if ("status" in value && "completed" in value && (value.status === "done") !== value.completed) {
    errors.push({ field: "completed", message: "completed no coincide con status." });
  }
  return { value, errors };
}

/** @param {Record<string, any>} value @param {FieldError[]} errors */
const finish = (value, errors) => (errors.length > 0 ? { ok: /** @type {const} */ (false), errors } : { ok: /** @type {const} */ (true), value });

const EDITABLE = Object.keys(FIELD_CHECKS);
const CREATABLE = EDITABLE.filter((name) => name !== "completed");

/**
 * POST: crea una tarea. `title` obligatorio; el resto es opcional (prioridad por defecto "medium").
 * @param {unknown} body
 * @returns {Result<import("../services/task.service.js").TaskInput & { title: string, priority: "low" | "medium" | "high" }>}
 */
export function validateCreate(body) {
  const input = body === undefined ? {} : body;
  if (!isPlainObject(input)) return { ok: false, errors: BODY_ERROR };
  const { value, errors } = collect(input, { required: ["title"], allowed: CREATABLE });
  value.priority ??= DEFAULT_PRIORITY;
  return /** @type {any} */ (finish(value, errors));
}

/**
 * PUT: reemplazo total. `title` y `priority` son obligatorios, y también el estado (`status` o `completed`): si el
 * cliente omite uno, no se adivina ni se conserva el anterior (eso sería un PATCH), se responde 400. Los campos
 * opcionales que no lleguen vuelven a su valor por defecto.
 * @param {unknown} body
 * @returns {Result<import("../services/task.service.js").TaskInput & { title: string, priority: "low" | "medium" | "high" }>}
 */
export function validateReplace(body) {
  if (!isPlainObject(body)) return { ok: false, errors: BODY_ERROR };
  const required = ["title", "priority", ...("status" in body ? [] : ["completed"])];
  const { value, errors } = collect(body, { required, allowed: EDITABLE });
  return /** @type {any} */ (finish(value, errors));
}

/**
 * PATCH: modificación parcial. Al menos un campo; los que lleguen deben ser válidos.
 * @param {unknown} body
 * @returns {Result<import("../services/task.service.js").TaskInput>}
 */
export function validatePatch(body) {
  if (!isPlainObject(body)) return { ok: false, errors: BODY_ERROR };
  const { value, errors } = collect(body, { required: [], allowed: EDITABLE });
  if (errors.length === 0 && Object.keys(value).length === 0) {
    return { ok: false, errors: [{ field: "body", message: `Indica al menos un campo: ${EDITABLE.join(", ")}.` }] };
  }
  return /** @type {any} */ (finish(value, errors));
}
