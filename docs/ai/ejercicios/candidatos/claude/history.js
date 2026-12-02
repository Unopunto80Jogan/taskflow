const DEFAULT_LIMIT = 50;

/**
 * Historial con deshacer y rehacer.
 * @template T
 * @param {T} initial Estado inicial.
 * @param {{ limit?: number }} [options] `limit`: máximo de pasos que se pueden deshacer (entero >= 1, por defecto 50).
 */
export function createHistory(initial, { limit = DEFAULT_LIMIT } = {}) {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError("limit debe ser un entero mayor o igual que 1.");
  }

  /** @type {T[]} */ const past = [];
  /** @type {T[]} */ const future = [];
  let present = initial;

  return {
    current: () => present,
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,

    /** @param {T} state */
    push(state) {
      if (Object.is(state, present) || state === present) return;
      past.push(present);
      if (past.length > limit) past.shift();
      present = state;
      future.length = 0;
    },

    undo() {
      if (past.length > 0) {
        future.push(present);
        present = /** @type {T} */ (past.pop());
      }
      return present;
    },

    redo() {
      if (future.length > 0) {
        past.push(present);
        present = /** @type {T} */ (future.pop());
      }
      return present;
    },
  };
}
