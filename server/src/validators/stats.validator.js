// Validación de los filtros del informe de estadísticas (parámetros de la URL). Igual que el resto de la frontera de
// red: nada de lo que llega se da por bueno. Los parámetros desconocidos o repetidos se rechazan.
import { isIsoDate } from "../domain/dates.js";
import { MAX_ASSIGNEE_LENGTH, MAX_LABEL_LENGTH, PRIORITIES } from "./task.validator.js";

/** @typedef {import("./task.validator.js").FieldError} FieldError */

const ALLOWED = ["priority", "label", "assignee", "from", "to"];

/**
 * @param {Record<string, unknown>} query `req.query`
 * @returns {{ ok: true, value: import("../domain/stats.js").StatsFilters } | { ok: false, errors: FieldError[] }}
 */
export function validateStatsQuery(query) {
  /** @type {FieldError[]} */
  const errors = [];
  /** @type {Record<string, string>} */
  const value = {};
  for (const key of Object.keys(query)) {
    if (!ALLOWED.includes(key)) errors.push({ field: key, message: "Parámetro no permitido." });
  }
  for (const key of ALLOWED) {
    const raw = query[key];
    if (raw === undefined || raw === "") continue;
    if (typeof raw !== "string") {
      errors.push({ field: key, message: "Debe indicarse una sola vez y como texto." });
      continue;
    }
    value[key] = raw.trim();
  }
  if (value.priority !== undefined && !PRIORITIES.includes(value.priority)) errors.push({ field: "priority", message: `La prioridad debe ser una de: ${PRIORITIES.join(", ")}.` });
  if (value.label !== undefined && (value.label.length === 0 || value.label.length > MAX_LABEL_LENGTH)) errors.push({ field: "label", message: `La etiqueta debe tener entre 1 y ${MAX_LABEL_LENGTH} caracteres.` });
  if (value.assignee !== undefined && (value.assignee.length === 0 || value.assignee.length > MAX_ASSIGNEE_LENGTH)) errors.push({ field: "assignee", message: `El responsable debe tener entre 1 y ${MAX_ASSIGNEE_LENGTH} caracteres.` });
  for (const key of ["from", "to"]) {
    if (value[key] !== undefined && !isIsoDate(value[key])) errors.push({ field: key, message: "La fecha debe tener el formato AAAA-MM-DD y existir en el calendario." });
  }
  if (errors.length === 0 && value.from !== undefined && value.to !== undefined && value.to < value.from) errors.push({ field: "to", message: "«to» no puede ser anterior a «from»." });
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value };
}
