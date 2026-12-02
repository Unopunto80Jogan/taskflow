export function createHistory(initial, options = {}) {
  const limit = options.limit ?? 50;

  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError("limit debe ser un entero mayor o igual que 1");
  }

  let history = [initial];
  let index = 0;

  return {
    current() {
      return history[index];
    },

    push(state) {
      if (state === history[index]) return;

      history = history.slice(0, index + 1);
      history.push(state);

      if (history.length > limit + 1) {
        history.shift();
      }

      index = history.length - 1;
    },

    undo() {
      if (index > 0) {
        index--;
      }

      return history[index];
    },

    redo() {
      if (index < history.length - 1) {
        index++;
      }

      return history[index];
    },

    canUndo() {
      return index > 0;
    },

    canRedo() {
      return index < history.length - 1;
    }
  };
}
