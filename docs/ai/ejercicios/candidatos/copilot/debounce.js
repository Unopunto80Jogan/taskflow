export function debounce(fn, ms) {
  if (typeof fn !== "function") {
    throw new TypeError("fn debe ser una función");
  }
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) {
    throw new RangeError("ms debe ser un número finito mayor o igual que 0");
  }

  let timer = null;

  function debounced(...args) {
    const context = this;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn.apply(context, args);
    }, ms);
  }

  debounced.cancel = function cancel() {
    clearTimeout(timer);
    timer = null;
  };

  return debounced;
}
