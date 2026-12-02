// Reloj falso mínimo y determinista para los tests de debounce.
// No usamos node:test mock.timers porque en Node 20.11 es experimental y
// clearTimeout(undefined) (válido en navegadores) lanza un TypeError.

/** Sustituye setTimeout/clearTimeout globales. Devuelve { tick, restore }. */
export function installFakeTimers() {
  const original = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };
  let now = 0;
  let nextId = 1;
  /** @type {Map<number, { due: number, fn: () => void }>} */
  const timers = new Map();

  globalThis.setTimeout = /** @type {any} */ ((fn, ms = 0, ...args) => {
    const id = nextId++;
    timers.set(id, { due: now + Number(ms), fn: () => fn(...args) });
    return id;
  });
  globalThis.clearTimeout = /** @type {any} */ ((id) => {
    timers.delete(id);
  });

  return {
    /** Avanza el reloj `ms` milisegundos ejecutando, en orden, los temporizadores vencidos. */
    tick(ms) {
      const target = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.due <= target).sort((a, b) => a[1].due - b[1].due || a[0] - b[0]);
        if (due.length === 0) break;
        const [id, timer] = due[0];
        timers.delete(id);
        now = Math.max(now, timer.due);
        timer.fn();
      }
      now = target;
    },
    pending: () => timers.size,
    restore() {
      globalThis.setTimeout = original.setTimeout;
      globalThis.clearTimeout = original.clearTimeout;
    },
  };
}
