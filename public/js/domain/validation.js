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
