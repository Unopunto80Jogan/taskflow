export function createHistory(initial, options = {}) {
  const limit = options.limit ?? 50;

  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError("options.limit debe ser un entero mayor o igual que 1");
  }

  let history = [initial];
  let index = 0;

  function current() {
    return history[index];
  }

  function push(state) {
    if (state === current()) {
      return current();
    }

    // Descarta los estados que se podían rehacer.
    history = history.slice(0, index + 1);

    history.push(state);
    index++;

    // Descarta los estados más antiguos si se supera el límite.
    if (history.length > limit + 1) {
      history.shift();
      index--;
    }

    return current();
  }

  function undo() {
    if (canUndo()) {
      index--;
    }

    return current();
  }

  function redo() {
    if (canRedo()) {
      index++;
    }

    return current();
  }

  function canUndo() {
    return index > 0;
  }

  function canRedo() {
    return index < history.length - 1;
  }

  return {
    current,
    push,
    undo,
    redo,
    canUndo,
    canRedo
  };
}
