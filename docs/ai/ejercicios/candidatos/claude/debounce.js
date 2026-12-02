/**
 * Retrasa la ejecución de `fn` hasta que pasen `ms` sin nuevas llamadas.
 * @template {(...args: any[]) => void} F
 * @param {F} fn
 * @param {number} ms
 * @returns {((...args: Parameters<F>) => void) & { cancel: () => void }}
 */
export function debounce(fn, ms) {
  if (typeof fn !== "function") throw new TypeError("fn debe ser una función.");
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) {
    throw new RangeError("ms debe ser un número finito mayor o igual que 0.");
  }

  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;

  const debounced = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      fn(...args);
    }, ms);
  };
  debounced.cancel = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  return debounced;
}
