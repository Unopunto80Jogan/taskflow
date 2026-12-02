export function createHistory(initial, options = {}) {
  const limit = options.limit === undefined ? 50 : options.limit;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError("limit debe ser un entero mayor o igual que 1");
  }

  const states = [initial];
  let index = 0;

  function current() {
    return states[index];
  }

  function push(state) {
    if (state === current()) return current();

    states.splice(index + 1);
    states.push(state);

    if (states.length > limit + 1) {
      states.shift();
    }
    index = states.length - 1;
    return current();
  }

  function undo() {
    if (index > 0) index -= 1;
    return current();
  }

  function redo() {
    if (index < states.length - 1) index += 1;
    return current();
  }

  return {
    current,
    push,
    undo,
    redo,
    canUndo: () => index > 0,
    canRedo: () => index < states.length - 1,
  };
}
