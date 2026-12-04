// Fechas de calendario (sin hora) en formato ISO `AAAA-MM-DD`. Son funciones puras y trabajan siempre en UTC para que
// el resultado no dependa de la zona horaria de la máquina (un servidor en Madrid y otro en Virginia darían lo mismo).

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** ¿Es una fecha real? Rechaza `2026-02-30` y `2026-13-01`, que un simple patrón de dígitos aceptaría. @param {unknown} value @returns {value is string} */
export function isIsoDate(value) {
  if (typeof value !== "string") return false;
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Fecha ISO de un instante (en UTC). @param {number} ms @returns {string} */
export function isoDateOf(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Suma un periodo a una fecha ISO. El mes conserva el día cuando puede y, si el mes de destino es más corto, usa su
 * último día (31 de enero + 1 mes = 28 o 29 de febrero, no el 3 de marzo).
 * @param {string} iso
 * @param {"daily" | "weekly" | "monthly"} every
 * @returns {string}
 */
export function addPeriod(iso, every) {
  const [year, month, day] = iso.split("-").map(Number);
  if (every === "daily" || every === "weekly") {
    const date = new Date(Date.UTC(year, month - 1, day + (every === "daily" ? 1 : 7)));
    return date.toISOString().slice(0, 10);
  }
  const lastDayOfTarget = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const date = new Date(Date.UTC(year, month, Math.min(day, lastDayOfTarget)));
  return date.toISOString().slice(0, 10);
}
