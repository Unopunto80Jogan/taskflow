// Validación en la frontera de red. Regla de oro del backend: NUNCA se confía en lo que envía el cliente.
// Son funciones puras: reciben el cuerpo de la petición y devuelven un resultado, sin tocar Express.
//
// Reglas deliberadamente iguales a las del frontend (public/js/domain/validation.js): un test de contrato
// comprueba que no se desincronizan. Pero el servidor NO depende de ese archivo: valida por su cuenta, porque
// cualquier cliente (curl, Postman, un atacante) puede saltarse el formulario.

export const PRIORITIES = Object.freeze(["low", "medium", "high"]);
export const DEFAULT_PRIORITY = "medium";
export const MAX_TITLE_LENGTH = 120;

/** @typedef {{ field: string, message: string }} FieldError */

/**
 * @template T
 * @typedef {{ ok: true, value: T } | { ok: false, errors: FieldError[] }} Result
 */

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const isPlainObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/** Colapsa cualquier secuencia de espacios (también tabuladores y saltos de línea) y recorta los extremos. @param {string} text */
const normalize = (text) => text.replace(/\s+/g, " ").trim();

/**
 * @param {unknown} body
 * @param {readonly string[]} allowed Campos permitidos. Cualquier otro se rechaza (evita la asignación masiva:
 * que un cliente intente fijar `id`, `createdAt` u otros campos internos).
 * @returns {FieldError[]}
 */
function unknownFields(body, allowed) {
  return Object.keys(/** @type {object} */ (body))
    .filter((key) => !allowed.includes(key))
    .map((key) => ({ field: key, message: "Campo no permitido." }));
}

/** @param {unknown} value @returns {{ value: string } | { error: string }} */
function checkTitle(value) {
  if (typeof value !== "string") return { error: "El título es obligatorio y debe ser un texto." };
  const title = normalize(value);
  if (title.length === 0) return { error: "El título no puede estar vacío." };
  if (title.length > MAX_TITLE_LENGTH) return { error: `El título no puede superar ${MAX_TITLE_LENGTH} caracteres.` };
  return { value: title };
}

/** @param {unknown} value @returns {{ value: "low" | "medium" | "high" } | { error: string }} */
function checkPriority(value) {
  if (typeof value !== "string" || !PRIORITIES.includes(value)) return { error: `La prioridad debe ser una de: ${PRIORITIES.join(", ")}.` };
  return { value: /** @type {"low" | "medium" | "high"} */ (value) };
}

/** @param {unknown} value @returns {{ value: boolean } | { error: string }} */
function checkCompleted(value) {
  if (typeof value !== "boolean") return { error: "completed debe ser true o false." };
  return { value };
}

const BODY_ERROR = [{ field: "body", message: "El cuerpo debe ser un objeto JSON." }];

/**
 * POST: crea una tarea. `title` obligatorio; `priority` opcional (por defecto "medium").
 * @param {unknown} body
 * @returns {Result<{ title: string, priority: "low" | "medium" | "high" }>}
 */
export function validateCreate(body) {
  const input = body === undefined ? {} : body;
  if (!isPlainObject(input)) return { ok: false, errors: BODY_ERROR };
  /** @type {FieldError[]} */
  const errors = unknownFields(input, ["title", "priority"]);
  const title = checkTitle(input.title);
  if ("error" in title) errors.push({ field: "title", message: title.error });
  const priority = "priority" in input ? checkPriority(input.priority) : { value: /** @type {"medium"} */ (DEFAULT_PRIORITY) };
  if ("error" in priority) errors.push({ field: "priority", message: priority.error });
  if (errors.length > 0 || "error" in title || "error" in priority) return { ok: false, errors };
  return { ok: true, value: { title: title.value, priority: priority.value } };
}

/**
 * PUT: reemplazo total. Todos los campos editables son obligatorios: si el cliente omite uno, no se adivina ni se
 * conserva el anterior (eso sería un PATCH), se responde 400.
 * @param {unknown} body
 * @returns {Result<{ title: string, priority: "low" | "medium" | "high", completed: boolean }>}
 */
export function validateReplace(body) {
  if (!isPlainObject(body)) return { ok: false, errors: BODY_ERROR };
  const errors = unknownFields(body, ["title", "priority", "completed"]);
  const title = checkTitle(body.title);
  const priority = checkPriority(body.priority);
  const completed = checkCompleted(body.completed);
  if ("error" in title) errors.push({ field: "title", message: title.error });
  if ("error" in priority) errors.push({ field: "priority", message: priority.error });
  if ("error" in completed) errors.push({ field: "completed", message: completed.error });
  if (errors.length > 0 || "error" in title || "error" in priority || "error" in completed) return { ok: false, errors };
  return { ok: true, value: { title: title.value, priority: priority.value, completed: completed.value } };
}

/**
 * PATCH: modificación parcial. Al menos un campo; los que lleguen deben ser válidos.
 * @param {unknown} body
 * @returns {Result<Partial<{ title: string, priority: "low" | "medium" | "high", completed: boolean }>>}
 */
export function validatePatch(body) {
  if (!isPlainObject(body)) return { ok: false, errors: BODY_ERROR };
  const errors = unknownFields(body, ["title", "priority", "completed"]);
  /** @type {Partial<{ title: string, priority: "low" | "medium" | "high", completed: boolean }>} */
  const value = {};
  if ("title" in body) {
    const r = checkTitle(body.title);
    if ("error" in r) errors.push({ field: "title", message: r.error });
    else value.title = r.value;
  }
  if ("priority" in body) {
    const r = checkPriority(body.priority);
    if ("error" in r) errors.push({ field: "priority", message: r.error });
    else value.priority = r.value;
  }
  if ("completed" in body) {
    const r = checkCompleted(body.completed);
    if ("error" in r) errors.push({ field: "completed", message: r.error });
    else value.completed = r.value;
  }
  if (errors.length === 0 && Object.keys(value).length === 0) {
    return { ok: false, errors: [{ field: "body", message: "Indica al menos un campo: title, priority o completed." }] };
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value };
}
