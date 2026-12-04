// Reglas de validación del dominio. Sin DOM ni almacenamiento: solo datos de entrada y salida.

/** @typedef {"low" | "medium" | "high"} Priority */

/** Prioridades válidas, de menor a mayor. */
export const PRIORITIES = Object.freeze(/** @type {const} */ (["low", "medium", "high"]));

/** Prioridad que se asigna cuando la recibida no es válida. */
export const DEFAULT_PRIORITY = /** @type {Priority} */ ("medium");

/** Longitud máxima del título de una tarea (coincide con el maxlength del formulario). */
export const MAX_TITLE_LENGTH = 120;

/** Error de validación esperado: se puede mostrar su mensaje al usuario. */
export class ValidationError extends Error {
  /** @param {string} message Mensaje legible para el usuario. */
  constructor(message) {
    super(message);
    this.name = "ValidationError";
  }
}

/**
 * Normaliza un título: lo convierte en texto, colapsa los espacios consecutivos y recorta los extremos.
 * @param {unknown} raw Valor recibido (puede ser null o undefined).
 * @returns {string} Título normalizado, posiblemente vacío.
 */
export function normalizeTitle(raw) {
  return String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Valida un título. No lanza: devuelve un resultado para que quien llama decida qué hacer.
 * @param {unknown} raw Título introducido por el usuario.
 * @returns {{ ok: true, value: string } | { ok: false, error: string }}
 */
export function validateTitle(raw) {
  const value = normalizeTitle(raw);
  if (value === "") return { ok: false, error: "La descripción no puede estar vacía." };
  if (value.length > MAX_TITLE_LENGTH) {
    return { ok: false, error: `La descripción no puede superar ${MAX_TITLE_LENGTH} caracteres.` };
  }
  return { ok: true, value };
}

/**
 * Indica si un valor es una prioridad válida.
 * @param {unknown} value
 * @returns {value is Priority}
 */
export function isPriority(value) {
  return typeof value === "string" && PRIORITIES.includes(/** @type {Priority} */ (value));
}

/**
 * Devuelve la prioridad recibida si es válida; en caso contrario, la prioridad por defecto.
 * @param {unknown} value
 * @returns {Priority}
 */
export function normalizePriority(value) {
  return isPriority(value) ? value : DEFAULT_PRIORITY;
}

// --- Campos tipo Planner ---------------------------------------------------------------------------------------
// Estas reglas SOLO sirven para avisar pronto y sin red; el servidor vuelve a validar todo (nunca se confía en el cliente).

/** @typedef {"todo" | "in_progress" | "done"} Status */
/** @typedef {"daily" | "weekly" | "monthly"} Recurrence */

export const STATUSES = Object.freeze(/** @type {const} */ (["todo", "in_progress", "done"]));
export const RECURRENCES = Object.freeze(/** @type {const} */ (["daily", "weekly", "monthly"]));
export const MAX_DESCRIPTION_LENGTH = 2000;
export const MAX_LABELS = 10;
export const MAX_LABEL_LENGTH = 30;
export const MAX_CHECKLIST_ITEMS = 30;
export const MAX_ASSIGNEE_LENGTH = 60;

/** @param {unknown} value @returns {value is Status} */
export const isStatus = (value) => typeof value === "string" && STATUSES.includes(/** @type {Status} */ (value));

/** @param {unknown} value @returns {value is Recurrence} */
export const isRecurrence = (value) => typeof value === "string" && RECURRENCES.includes(/** @type {Recurrence} */ (value));

/** ¿Es una fecha real `AAAA-MM-DD`? (rechaza 2026-02-30). @param {unknown} value @returns {value is string} */
export function isIsoDate(value) {
  if (typeof value !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** «a, b, c» → ["a", "b", "c"] sin vacíos ni repetidos (sin distinguir mayúsculas). @param {string} text @returns {string[]} */
export function parseLabels(text) {
  /** @type {string[]} */
  const labels = [];
  for (const raw of text.split(",")) {
    const label = normalizeTitle(raw);
    if (label !== "" && !labels.some((existing) => existing.toLowerCase() === label.toLowerCase())) labels.push(label);
  }
  return labels;
}

/** Una subtarea por línea; «[x] texto» la marca como hecha. @param {string} text @returns {Array<{ text: string, done: boolean }>} */
export function parseChecklist(text) {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const match = /^\s*\[([xX ]?)\]\s*(.*)$/.exec(line);
      return match ? { text: normalizeTitle(match[2]), done: match[1].toLowerCase() === "x" } : { text: normalizeTitle(line), done: false };
    })
    .filter((item) => item.text !== "");
}

/** Operación inversa de `parseChecklist`, para rellenar el editor. @param {ReadonlyArray<{ text: string, done: boolean }>} items */
export const checklistToText = (items) => items.map((item) => `[${item.done ? "x" : " "}] ${item.text}`).join("\n");

/**
 * @typedef {object} TaskFieldsInput Lo que escribe el usuario (todo en texto, tal como lo dan los campos del formulario).
 * @property {string} [description]
 * @property {string} [status]
 * @property {string} [startDate]
 * @property {string} [dueDate]
 * @property {string} [labels] Separadas por comas.
 * @property {string} [assignee]
 * @property {string} [recurrence]
 * @property {string} [checklist] Una por línea.
 */

/**
 * Valida y convierte los campos adicionales de una tarea al formato de la API.
 * @param {TaskFieldsInput} raw
 * @returns {{ ok: true, value: Record<string, unknown> } | { ok: false, error: string }}
 */
export function validateTaskFields(raw) {
  const description = (raw.description ?? "").replace(/\r\n/g, "\n").trim();
  if (description.length > MAX_DESCRIPTION_LENGTH) return { ok: false, error: `Las notas no pueden superar ${MAX_DESCRIPTION_LENGTH} caracteres.` };

  const status = raw.status === undefined || raw.status === "" ? "todo" : raw.status;
  if (!isStatus(status)) return { ok: false, error: "El estado no es válido." };

  const startDate = raw.startDate === undefined || raw.startDate === "" ? null : raw.startDate;
  const dueDate = raw.dueDate === undefined || raw.dueDate === "" ? null : raw.dueDate;
  if (startDate !== null && !isIsoDate(startDate)) return { ok: false, error: "La fecha de inicio no es válida." };
  if (dueDate !== null && !isIsoDate(dueDate)) return { ok: false, error: "La fecha límite no es válida." };
  if (startDate !== null && dueDate !== null && dueDate < startDate) return { ok: false, error: "La fecha límite no puede ser anterior a la fecha de inicio." };

  const labels = parseLabels(raw.labels ?? "");
  if (labels.length > MAX_LABELS) return { ok: false, error: `No puede haber más de ${MAX_LABELS} etiquetas.` };
  if (labels.some((label) => label.length > MAX_LABEL_LENGTH)) return { ok: false, error: `Cada etiqueta puede tener como máximo ${MAX_LABEL_LENGTH} caracteres.` };

  const checklist = parseChecklist(raw.checklist ?? "");
  if (checklist.length > MAX_CHECKLIST_ITEMS) return { ok: false, error: `No puede haber más de ${MAX_CHECKLIST_ITEMS} subtareas.` };
  if (checklist.some((item) => item.text.length > MAX_TITLE_LENGTH)) return { ok: false, error: `Cada subtarea puede tener como máximo ${MAX_TITLE_LENGTH} caracteres.` };

  const assignee = normalizeTitle(raw.assignee);
  if (assignee.length > MAX_ASSIGNEE_LENGTH) return { ok: false, error: `El responsable puede tener como máximo ${MAX_ASSIGNEE_LENGTH} caracteres.` };

  const recurrence = raw.recurrence === undefined || raw.recurrence === "" ? null : raw.recurrence;
  if (recurrence !== null && !isRecurrence(recurrence)) return { ok: false, error: "La repetición no es válida." };

  return { ok: true, value: { description, status, startDate, dueDate, labels, checklist, assignee: assignee === "" ? null : assignee, recurrence } };
}
